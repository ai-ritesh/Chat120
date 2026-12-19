import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import ts from 'typescript';

const alerts = [], listeners = {}, storage = new Map();
const document = { visibilityState: 'visible', hasFocus: () => true, addEventListener() {} };
const Notification = { permission: 'default', requestPermission: async () => Notification.permission = 'granted' };
const window = { Notification, addEventListener() {} };
const navigator = { serviceWorker: {
  register: async () => {},
  ready: Promise.resolve({
    showNotification: async (title, options) => alerts.push({ title, options }),
    getNotifications: async () => alerts.map(item => ({ data: item.options.data, close() { item.closed = true; } })),
  }),
} };
const localStorage = {
  setItem: (key, val) => storage.set(key, val),
  getItem: key => storage.get(key),
  removeItem: key => storage.delete(key),
};
const modules = {
  react: { useRef: current => ({ current }), useEffect: fn => fn() },
  './firebase': {
    auth: { currentUser: { uid: 'auth' } },
    collection: (_, name, id) => id, query: id => id, where() {}, orderBy() {}, doc() {},
    runTransaction: async () => {}, onSnapshot: (id, options, cb) => { listeners[id] = cb; },
  },
};
function load(name) {
  const source = readFileSync(new URL('../src/lib/' + name + '.ts', import.meta.url), 'utf8')
    .replaceAll('import.meta', '({ env: {} })');
  const exports = {};
  runInNewContext(ts.transpile(source, { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 }),
    { require: key => modules[key], exports, window, navigator, document, Notification, localStorage });
  return exports;
}
const browser = modules['./browserApp'] = load('browserApp');
const { useChatReceipts } = load('receipts');
assert.equal(await browser.setMessageNotifications('me', true), true);
assert.equal(await browser.setMessageNotifications('new-id', true, false), false);
assert.equal(await browser.setMessageNotifications('me', true, false), true);

function open(seen = 0) {
  useChatReceipts({ uid: 'me', chatIds: ['a', 'b'], activeChatId: 'a', notificationsEnabled: false,
    seenThrough: { b: seen }, blockedUsers: ['blocked'], onNotificationFailure: () => assert.fail() });
}
async function send(chat, id, time, extra = {}) {
  const data = { createdAt: { toMillis: () => time }, senderId: 'peer', ...extra };
  const docs = [{ id, get: key => data[key] }];
  listeners[chat]({ metadata: {}, docs, docChanges: () => docs.map(doc => ({type:'added', doc})) });
  await new Promise(resolve => setImmediate(resolve));
}
const now = Date.now();
open();
await send('b', 'old', now - 3600000);
await send('b', 'clock-skew', now - 30000);
await send('b', 'clock-skew', now - 30000);
assert.equal(alerts.length, 1);
open(now);
await send('b', 'seen', now);
await send('a', 'reading', now);
document.hasFocus = () => false;
await send('a', 'visible-without-keyboard-focus', now + 1);
assert.equal(alerts.length, 1, 'The visible chat should stay quiet when Chrome loses keyboard focus');
document.hasFocus = () => true;
document.visibilityState = 'hidden';
const pending = send('a', 'return-before-display', now + 2);
document.visibilityState = 'visible';
await pending;
assert.equal(alerts.length, 1, 'Returning to the conversation should cancel its pending notification');
await send('b', 'blocked', now + 1, { senderId: 'blocked' });
await send('b', 'mine', now + 2, { senderId: 'me' });
assert.equal(alerts.length, 1);
document.visibilityState = 'hidden';
await send('a', 'new', now + 3);
assert.equal(alerts.length, 2);
assert.equal(alerts[1].options.data.chatId, 'a');
const docs = ['burst1', 'burst2', 'burst3'].map((id, index) => {
  const data = {senderId:'peer', createdAt:{toMillis:()=>now + 5 + index}};
  return {id, get:key=>data[key]};
});
const batch = {metadata:{},docs,docChanges:()=>docs.map(doc=>({type:'added',doc}))};
listeners.a(batch);
listeners.a(batch);
await new Promise(resolve => setImmediate(resolve));
assert.equal(alerts.length, 5);
assert.equal(new Set(alerts.map(item => item.options.tag)).size, 5);
await browser.closeReadNotifications('a', now + 6);
assert.deepEqual(alerts.map(item=>!!item.closed), [false,true,true,true,false]);
navigator.locks = { query: async () => ({ held: [{name:'chat120-viewing/b'}] }) };
await send('b', 'visible-in-another-tab', now + 8);
assert.equal(alerts.length, 5);
delete navigator.locks;
await browser.setMessageNotifications('me', false);
await send('b', 'disabled', now + 8);
assert.equal(alerts.length, 5);
Notification.permission = 'denied';
assert.equal(await browser.showBrowserNotification({ title: 'Test', body: 'Test' }), false);
console.log('Browser simulation passed for per-ID permission, clock skew, duplicate, active, blocked and hidden chat alerts.');
