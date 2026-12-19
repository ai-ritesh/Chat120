import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';

const actions = {};
const notifications = [];
const windows = [];
const opened = [];
const origin = 'https://chat120.test';
const self = {
  location: { origin },
  addEventListener(name, handler) { actions[name] = handler; },
  clients: {
    matchAll: async () => windows,
    openWindow: async url => opened.push(url),
  },
  registration: { showNotification: async (_, options) => notifications.push(options) },
};
runInNewContext(readFileSync(new URL('../public/sw.js', import.meta.url), 'utf8'), { self, URL });
async function dispatch(name, event) {
  let task;
  actions[name]({ ...event, waitUntil(promise) { task = promise; } });
  await task;
}

const chatId = 'dm_CW-1111_CW-2222';
const push = { data: { json: () => ({ data: { kind: 'chat120-message', chatId, messageId: 'm1', sentAt: '100' } }) } };
await dispatch('push', { data: { json: () => ({}) } });
assert.equal(notifications.length, 0);
await dispatch('push', push);
assert.equal(notifications.length, 1);
assert.equal(notifications[0].data.chatId, chatId);
const click = { notification: { data: notifications[0].data, close() {} } };
await dispatch('notificationclick', click);
assert.equal(opened[0], origin + '/?chat=' + chatId);
let focused = false;
let received;
windows.push({
  url: origin, focused: true,
  focus: async () => { focused = true; },
  postMessage: event => { received = event; },
});
await dispatch('push', push);
assert.equal(notifications.length, 1);
windows[0].focused = false;
windows[0].visibilityState = 'visible';
await dispatch('push', push);
assert.equal(notifications.length, 1, 'A visible Chat120 tab handles its own alerts');
await dispatch('notificationclick', click);
assert(focused);
assert.equal(received.type, 'chat120-open');
assert.equal(received.chatId, chatId);
assert.equal(opened.length, 1);
console.log('Passed simulated background alerts, focused-window suppression, and both notification click paths.');

windows.length = 0;
await dispatch('push', {data:{json:()=>({data:{kind:'chat120-message', chatId, messageId:'m2', sentAt:'101'}})}});
assert.notEqual(notifications[0].tag, notifications[1].tag);
const { sendMessageNotification } = await import('../functions/notifications.js');
const chat = { type: 'dm', requestStatus: 'accepted', participants: ['a', 'b'] };
const recipient = { authUid: 'device' };
const device = { uid: 'b', token: 'fixture' };
const rows = { ['chats/' + chatId]: chat, 'users/b': recipient, 'pushDevices/device': device };
const db = {
  collection: name => ({ doc: id => {
    const path = name + '/' + id;
    return { path, get: async () => ({ data: () => rows[path], get: key => rows[path]?.[key] }) };
  } }),
  runTransaction: fn => fn({ get: ref => ref.get(), delete: ref => delete rows[ref.path] }),
};
const sent = [];
const messaging = { sendEachForMulticast: async payload => {
  sent.push(payload);
  return { failureCount: 0 };
} };
const message = { senderId: 'a', text: 'Private contents' };
const event = { params: { chatId, messageId: 'm1' }, data: {
  after: { exists: true, get: key => message[key], ref: { firestore: db } },
} };
const deliver = () => sendMessageNotification(event, messaging, { warn() {} });
await deliver(); // Upload still in progress.
message.createdAt = 100;
recipient.blockedUsers = ['a'];
await deliver();
recipient.blockedUsers = [];
recipient.expiresAt = 1;
await deliver();
recipient.expiresAt = null;
chat.requestStatus = 'pending';
await deliver();
chat.requestStatus = 'accepted';
chat.readThrough = { b: { toMillis: () => 100 } };
await deliver();
delete chat.readThrough;
assert.equal(sent.length, 0);
await deliver();
assert.equal(sent.length, 1);
assert.deepEqual(sent[0].tokens, ['fixture']);
assert.deepEqual(sent[0].data, { kind: 'chat120-message', chatId, messageId: 'm1', sentAt: '100' });
await dispatch('push', { data: { json: () => sent[0] } });
event.data.before = { get: key => message[key] };
await deliver();
assert.equal(sent.length, 1);
delete event.data.before;
const expired = { failureCount: 1, responses: [{ error: { code: 'messaging/registration-token-not-registered' } }] };
messaging.sendEachForMulticast = async () => {
  device.token = 'refreshed';
  return expired;
};
await deliver();
assert.equal(rows['pushDevices/device'].token, 'refreshed');
messaging.sendEachForMulticast = async () => expired;
await deliver();
assert.equal(rows['pushDevices/device'], undefined);
console.log('Passed simulated recipient filtering, upload completion, private payloads and expired device cleanup.');
