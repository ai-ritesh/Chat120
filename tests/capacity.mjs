import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PGlite } from '@electric-sql/pglite';
import { schema } from '../server/database.js';
import { request, cleanup } from '../server/store.js';
import { readFileSync } from 'node:fs';

test('production schedule targets the private 15-minute cleanup handler', () => {
  const config = JSON.parse(readFileSync(new URL('../vercel.json', import.meta.url)));
  assert.deepEqual(config.schedules.cleanup, { schedule: '*/15 * * * *', function: 'api/cleanup' });
  assert.equal(config.functions['api/cleanup.js'].experimentalTriggers[0].type, 'schedule/v1beta');
});

test('60 guests expire together, then 60 replacements join without inheriting data', async (t) => {
  const sql = new PGlite();
  t.after(() => sql.close());
  await sql.exec(schema);
  const now = 1800000000000;
  const send = (auth, writes, time = now) =>
    sql.transaction((tx) => request(tx, auth, { action: 'commit', writes }, time));
  const set = (path, data) => ({ path, data, mode: 'set' });
  const register = (uid, authUid, duration, time) =>
    send(
      authUid,
      [
        set('accountSessions/' + authUid, { uid }),
        set('users/' + uid, { uid, authUid, isPublic: true, autoDeleteDuration: duration }),
      ],
      time,
    );
  const guests = Array.from({ length: 60 }, (_, i) => 'CW-' + String(i).padStart(4, '0'));
  const count = async (parent) =>
    Number(
      (await sql.query('SELECT count(*) AS n FROM chat120_docs WHERE parent=$1', [parent])).rows[0].n,
    );
  await register('Saved', 'owner', null);
  await Promise.all(guests.map((id) => register(id, 'first-' + id, 3600000)));
  assert.equal(await count('users'), 61);
  for (const id of guests) {
    const chatId = 'dm_' + id + '_Saved',
      chat = 'chats/' + chatId;
    await send('first-' + id, [
      set(chat, {
        type: 'dm',
        participants: [id, 'Saved'],
        requestSenderId: id,
        requestReceiverId: 'Saved',
        approvalVersion: 1,
        requestStatus: 'accepted',
        acceptedAt: { $op: 'now' },
        disappearingDuration: null,
      }),
      set(chat + '/messages/file', { chatId, senderId: id, isChunked: true }),
      set(chat + '/messages/file/chunks/0', { index: 0, data: 'a'.repeat(1024) }),
      { path: chat + '/messages/file', mode: 'update', data: { createdAt: { $op: 'now' } } },
      set('pushDevices/first-' + id, { uid: id, token: 'dummy' }),
    ]);
    await send('owner', [
      set(chat + '/messages/keep', {
        chatId,
        senderId: 'Saved',
        text: 'saved',
        createdAt: { $op: 'now' },
      }),
    ]);
  }
  assert.deepEqual(await cleanup(sql, now + 3599999), { profiles: 0, messages: 0 });
  await assert.rejects(
    request(sql, 'first-' + guests[0], { action: 'read', path: 'chats' }, now + 3600000),
    { reason: 'permission-denied' },
  );
  assert.deepEqual(await sql.transaction((tx) => cleanup(tx, now + 3600000)), {
    profiles: 60,
    messages: 60,
  });
  assert.equal(await count('users'), 1);
  assert.equal(await count('accountSessions'), 1);
  assert.equal(await count('pushDevices'), 0);
  assert.equal(await count('chats'), 60);
  const retained = await sql.query("SELECT path,body FROM chat120_docs WHERE parent LIKE 'chats/%'");
  assert.equal(retained.rows.length, 60);
  assert(retained.rows.every((r) => r.body.senderId === 'Saved' && r.body.text === 'saved'));
  await Promise.all(guests.map((id) => register(id, 'second-' + id, 3600000, now + 3600001)));
  assert.equal(await count('users'), 61);
  const result = await request(
    sql,
    'second-' + guests[0],
    { action: 'read', path: 'chats' },
    now + 3600002,
  );
  assert.equal(result.rows.length, 0);
  assert.equal((await cleanup(sql, now + 3600002)).profiles, 0);
});

import { checkCapacity } from '../server/capacity.js';
test('storage check permits reuse of vacuumed space and rejects excess uploads', async () => {
  let used = 500000000;
  const sql = {
    query: async (query) => ({
      rows: [{ bytes: query.includes('pg_database_size') ? 950000000 : used }],
    }),
  };
  await checkCapacity(sql, 100000000);
  used = 790000000;
  await assert.rejects(checkCapacity(sql, 20000000), { reason: 'storage-full' });
  await checkCapacity(sql, 50);
});

test('multi-page polls skip unchanged histories and invalidate on deletion', async (t) => {
  const sql = new PGlite();
  t.after(() => sql.close());
  await sql.exec(schema);
  await sql.query(
    "INSERT INTO chat120_docs(path,parent,body) VALUES ('accountSessions/A','accountSessions',jsonb_build_object('uid','test')),('users/test','users',jsonb_build_object('authUid','A','uid','test'))",
  );
  await sql.query(
    "INSERT INTO chat120_docs(path,parent,body) SELECT 'users/u'||n,'users',jsonb_build_object('uid','u'||n) FROM generate_series(1,170) n",
  );
  const q = { action: 'read', path: 'users' };
  const first = await request(sql, 'A', q);
  assert.equal(first.rows.length, 150);
  const second = await request(sql, 'A', { ...q, after: first.next });
  assert.equal(second.rows.length, 21);
  assert((await request(sql, 'A', { ...q, fingerprint: first.fingerprint })).unchanged);
  await sql.query("DELETE FROM chat120_docs WHERE path='users/u99'");
  assert.notEqual((await request(sql, 'A', q)).fingerprint, first.fingerprint);
});
