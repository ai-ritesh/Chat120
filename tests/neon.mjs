import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PGlite } from '@electric-sql/pglite';
import { schema } from '../server/database.js';
import { request, cleanup } from '../server/store.js';
import * as db from '../src/lib/neon.ts';
import { POST } from '../api/data.js';
import { EventEmitter } from 'node:events';
import { startCleaner, intervalMs } from '../server/local-cleaner.js';

test('local server runs immediately and every 15 minutes until shutdown', async (t) => {
  t.mock.timers.enable({ apis: ['setInterval'] });
  const server = new EventEmitter();
  let calls = 0;
  startCleaner(server, async () => ({ runs: ++calls }));
  await Promise.resolve();
  assert.equal(calls, 1);
  assert.equal(intervalMs, 900000);
  t.mock.timers.tick(899999);
  assert.equal(calls, 1);
  t.mock.timers.tick(1);
  await Promise.resolve();
  assert.equal(calls, 2);
  server.emit('close');
  t.mock.timers.tick(900000);
  assert.equal(calls, 2);
});

test('server refuses requests without authentication', async () => {
  process.env.FIREBASE_PROJECT_ID = 'demo-chat120';
  process.env.DATABASE_URL = 'postgres://unused';
  assert.equal((await POST(new Request('http://localhost/api/data'))).status, 401);
});
test('Chat120 browser adapter against local PostgreSQL', async (t) => {
  const sql = new PGlite();
  t.after(() => sql.close());
  await sql.exec(schema);
  let now = 1770000000000;
  const realFetch = global.fetch;
  t.after(() => (global.fetch = realFetch));
  global.fetch = async (_, init) => {
    try {
      const result = await sql.transaction((tx) =>
        request(tx, init.headers.Authorization.slice(7), JSON.parse(init.body), now),
      );
      return Response.json(result);
    } catch (e) {
      if (!e.reason) throw e;
      return Response.json({ code: e.reason }, { status: 403 });
    }
  };
  const register = async (id, duration, isPublic) => {
    const authUid = 'auth-' + id;
    const client = db.database({ currentUser: { getIdToken: async () => authUid } });
    await db.runTransaction(client, async (tx) => {
      const ref = db.doc(client, 'accountSessions', authUid);
      assert(!(await tx.get(ref)).exists());
      tx.set(ref, { uid: id });
      tx.set(db.doc(client, 'users', id), { uid: id, authUid, autoDeleteDuration: duration, isPublic });
    });
    return client;
  };
  const a = await register('Alice', 10800000, true),
    b = await register('Bob', null, false),
    e = await register('Eve', 3600000, true);
  const chat = (x) => db.doc(x, 'chats', 'dm_Alice_Bob');
  const msg = (x, id) => db.doc(chat(x), 'messages', id);
  const dm = {
    type: 'dm',
    participants: ['Alice', 'Bob'],
    requestSenderId: 'Alice',
    requestReceiverId: 'Bob',
    approvalVersion: 1,
  };
  const denied = (p) => assert.rejects(p, (e) => e.code === 'permission-denied');
  await denied(db.setDoc(chat(a), { ...dm, requestStatus: 'accepted' }));
  await db.setDoc(chat(a), { ...dm, requestStatus: 'pending' });
  await denied(db.getDoc(chat(e)));
  await denied(db.updateDoc(chat(a), { requestStatus: 'accepted' }));
  await denied(db.getDocs(db.collection(chat(a), 'messages')));
  await db.updateDoc(chat(b), {
    requestStatus: 'accepted',
    acceptedAt: db.serverTimestamp(),
    lastMessageAt: db.serverTimestamp(),
  });
  const q = db.query(
    db.collection(b, 'chats'),
    db.where('participants', 'array-contains', 'Bob'),
    db.where('type', '==', 'dm'),
  );
  assert.equal((await db.getDocs(q)).size, 1);
  const received = (await db.getDoc(chat(b))).get('acceptedAt');
  await db.updateDoc(chat(b), { 'readThrough.Bob': received });
  assert.equal((await db.getDoc(chat(a))).get('readThrough').Bob.toMillis(), now);
  const file = msg(a, 'file');
  await db.setDoc(file, { senderId: 'Alice', chatId: chat(a).id, isChunked: true, totalChunks: 1 });
  await denied(db.updateDoc(file, { createdAt: db.serverTimestamp() }));
  const payload = 'data:application/octet-stream;base64,' + 'A'.repeat(614400);
  await db.setDoc(db.doc(file, 'chunks', '0'), { data: payload, index: 0 });
  const batch = db.writeBatch(a);
  batch.update(file, { createdAt: db.serverTimestamp() });
  batch.update(chat(a), { lastMessage: 'File', lastMessageAt: db.serverTimestamp() });
  await batch.commit();
  assert.equal((await db.getDoc(msg(b, 'file'))).get('createdAt').toMillis(), now);
  assert.equal((await db.getDoc(db.doc(msg(b, 'file'), 'chunks', '0'))).get('data'), payload);
  await denied(db.getDoc(db.doc(msg(e, 'file'), 'chunks', '0')));
  await db.setDoc(msg(b, 'keep'), {
    senderId: 'Bob',
    chatId: chat(b).id,
    text: 'permanent',
    createdAt: db.serverTimestamp(),
  });
  await denied(db.deleteDoc(msg(a, 'keep')));
  assert.equal(
    (
      await db.getDocs(
        db.query(
          db.collection(chat(b), 'messages'),
          db.where('createdAt', '>', new Date(now - 1)),
          db.orderBy('createdAt'),
        ),
      )
    ).size,
    2,
  );
  const pub = db.doc(b, 'chats', 'dm_Bob_Alice');
  await db.setDoc(pub, {
    ...dm,
    participants: ['Bob', 'Alice'],
    requestSenderId: 'Bob',
    requestReceiverId: 'Alice',
    requestStatus: 'accepted',
    acceptedAt: db.serverTimestamp(),
  });
  assert.equal((await db.getDoc(pub)).get('requestStatus'), 'accepted');
  const outsider = db.writeBatch(e);
  outsider.delete(db.doc(e, 'accountSessions', 'auth-Eve'));
  outsider.delete(db.doc(e, 'users', 'Bob'));
  await denied(outsider.commit());
  const stale = db.writeBatch(a);
  await stale.get(chat(a));
  stale.update(chat(a), { lastMessage: 'old' });
  await db.updateDoc(chat(b), { disappearingDuration: null });
  await assert.rejects(stale.commit(), (e) => e.code === 'aborted');
  now += 7200000;
  assert.equal((await cleanup(sql, now)).profiles, 1);
  assert((await db.getDoc(file)).exists());
  await db.updateDoc(chat(b), { disappearingDuration: 7200000 });
  assert.equal((await cleanup(sql, now)).messages, 1);
  assert(!(await db.getDoc(file)).exists());
  assert.equal(
    (await sql.query("SELECT path FROM chat120_docs WHERE path LIKE '%/chunks/%'")).rows.length,
    0,
  );
  now += 3600000;
  await denied(db.getDoc(chat(a)));
  assert.equal((await cleanup(sql, now)).profiles, 1);
  assert((await db.getDoc(msg(b, 'keep'))).exists());
  assert((await db.getDoc(chat(b))).get('archived'));
  assert.equal((await cleanup(sql, now)).profiles, 0);
  const manual = db.writeBatch(b);
  manual.delete(db.doc(b, 'accountSessions', 'auth-Bob'));
  manual.delete(db.doc(b, 'users', 'Bob'));
  await manual.commit();
  assert(!(await db.getDoc(db.doc(b, 'accountSessions', 'auth-Bob'))).exists());
});
