import { checkCapacity } from './capacity.js';
import { isDeepStrictEqual as same } from 'node:util';
const ok = (condition, code = 'permission-denied') => {
  if (!condition) throw Object.assign(Error(code), { reason: code });
};
const valid = (id) =>
  typeof id === 'string' && /^[a-zA-Z0-9_-]{1,160}$/.test(id) && !(id in Object.prototype);
const live = (u, t) => u && (!u.expiresAt || u.expiresAt > t);
const member = (c, id) => !!id && !!c?.participants?.includes(id);
const approved = (c) =>
  c.type === 'group' || c.participants.length === 1 || c.requestStatus === 'accepted';
const stamp = (t) => ({ $time: t });
const get = async (sql, path) =>
  (await sql.query('SELECT path,body,version::text FROM chat120_docs WHERE path=$1', [path])).rows[0];
const put = (sql, path, body) =>
  sql.query(
    `INSERT INTO chat120_docs(path,parent,body) VALUES($1,$2,$3)
 ON CONFLICT(path) DO UPDATE SET body=excluded.body,version=DEFAULT`,
    [path, path.slice(0, path.lastIndexOf('/')), JSON.stringify(body)],
  );
const drop = (sql, path) =>
  sql.query('DELETE FROM chat120_docs WHERE path=$1 OR starts_with(path,$2)', [path, path + '/']);
const keyPattern =
  /^(users|accountSessions|pushDevices|calls|chats)(\/[^/]+(\/messages(\/[^/]+(\/chunks(\/[^/]+)?)?)?)?)?$/;
function pathParts(path) {
  ok(typeof path === 'string' && keyPattern.test(path));
  const p = path.split('/');
  ok(p.every(valid) && (p.length <= 2 || p[0] === 'chats'));
  return p;
}
function patch(old, changes, now) {
  const out = structuredClone(old);
  for (const [key, value] of Object.entries(changes)) {
    const parts = key.split('.');
    ok(parts.every(valid) && parts.length <= 3);
    let target = out;
    const field = parts.pop();
    for (const part of parts) target = target[part] ??= {};
    const prev = target[field] ?? [];
    switch (value?.$op) {
      case 'remove':
        target[field] = prev.filter((x) => !value.values.includes(x));
        break;
      case 'union':
        target[field] = [...new Set([...prev, ...value.values])];
        break;
      case 'delete':
        delete target[field];
        break;
      case 'now':
        target[field] = stamp(now);
        break;
      default:
        target[field] = value;
    }
  }
  return out;
}
export async function request(sql, auth, req, now = Date.now()) {
  ok(valid(auth));
  ok(req && typeof req === 'object');
  const load = async (path) => (await get(sql, path))?.body;
  const session = 'accountSessions/' + auth;
  const owner = (await load(session))?.uid;
  const profile = owner && (await load('users/' + owner));
  const uid = live(profile, now) && profile.authUid === auth ? owner : null;
  const contact = async (c) => {
    if (c.type !== 'dm' || c.participants.length === 1) return true;
    const other = c.participants.find((id) => id !== uid);
    const u = await load('users/' + other);
    return live(u, now) && !u.blockedUsers?.includes(uid) && !profile.blockedUsers?.includes(other);
  };
  async function read(path, filters = [], after = '') {
    ok(
      Array.isArray(filters) && filters.length <= 8 && typeof after === 'string' && after.length <= 1024,
    );
    const parts = pathParts(path),
      [kind, id, , mid] = parts;
    const list = parts.length % 2 === 1;
    let condition = list ? 'parent=$1' : 'path=$1',
      args = [path];
    if (kind === 'accountSessions' || kind === 'pushDevices') ok(id === auth);
    else if (kind === 'users') {
      if (!uid) {
        ok(!list || filters.some((f) => f.field === 'authUid' && f.value === auth && f.op === '=='));
        condition += " AND body->>'authUid'=$2";
        args.push(auth);
      }
    } else {
      ok(uid);
      if (parts.length > 2) {
        const c = await load('chats/' + id);
        ok(member(c, uid) && approved(c));
        if (parts.length >= 5) {
          const msg = await load('chats/' + id + '/messages/' + mid);
          ok(msg && (!msg.deletedForEveryone || msg.senderId === uid));
        }
      } else if (list) {
        condition += " AND (body->'participants') ? $2";
        args.push(uid);
      }
    }
    if (list) {
      for (const f of filters) {
        if (!f.op) continue;
        ok(
          {
            users: ['authUid'],
            chats: parts.length === 1 ? ['type', 'participants'] : ['senderId', 'createdAt'],
            calls: ['receiverId'],
          }[kind]?.includes(f.field),
        );
        if (kind === 'users') ok(f.value === auth && f.op === '==');
        ok(valid(f.field) && ['==', 'array-contains', '>'].includes(f.op));
        const n = args.push(f.field);
        if (f.op === '>') {
          ok(f.field === 'createdAt' && Number.isFinite(f.value));
          args.pop();
          condition += " AND (body->'createdAt'->>'$time')::bigint > $" + args.push(f.value);
        } else
          condition +=
            ' AND (body->$' +
            n +
            '::text) ' +
            (f.op === '=='
              ? '= $' + args.push(JSON.stringify(f.value)) + '::jsonb'
              : '? $' + args.push(f.value));
      }
      if (filters.some((f) => f.order === 'createdAt')) condition += " AND body ? 'createdAt'";
      condition += ' AND path > $' + args.push(after);
    }
    // Skip unchanged pages on polls. Bound response size for large base64 chunks.
    // The page list is stable for unchanged histories, even with large attachments.
    // Compute the digest in the database so repeated polls do not transfer bodies.
    let fingerprint;
    if (list && !after) {
      fingerprint = (
        await sql.query(
          "SELECT md5(coalesce(string_agg(path||':'||version::text,',' ORDER BY path),'')) AS revision FROM chat120_docs WHERE " +
            condition,
          args,
        )
      ).rows[0].revision;
      if (req.fingerprint === fingerprint) return { unchanged: true };
    }
    const meta = (
      await sql.query(
        'SELECT path,version::text,octet_length(body::text) AS bytes FROM chat120_docs WHERE ' +
          condition +
          ' ORDER BY path LIMIT 151',
        args,
      )
    ).rows;
    let bytes = 0;
    const keys = [];
    for (const m of meta) {
      if (keys.length >= 150 || bytes + Number(m.bytes) > 3000000) break;
      keys.push(m.path);
      bytes += Number(m.bytes);
    }
    const rows = keys.length
      ? (
          await sql.query(
            'SELECT path,version::text,body FROM chat120_docs WHERE path=ANY($1::text[]) ORDER BY path',
            [keys],
          )
        ).rows
      : [];
    for (const row of rows) {
      const b = row.body;
      if (parts.length === 2 && ['chats', 'calls'].includes(kind)) ok(member(b, uid));
      if (kind === 'users' && b.authUid !== auth) {
        row.body = {
          uid: b.uid,
          displayName: b.displayName,
          username: b.username,
          photoURL: b.photoURL,
          isPublic: b.isPublic,
          expiresAt: b.expiresAt,
          createdAtMs: b.createdAtMs,
          blockedUsers: b.blockedUsers?.includes(uid) ? [uid] : [],
        };
      }
    }
    return {
      rows,
      fingerprint,
      next: keys.length < meta.length ? keys.at(-1) : null,
    };
  }
  if (req.action === 'read') return read(req.path, req.filters, req.after);
  ok(
    req.action === 'commit' &&
      Array.isArray(req.writes) &&
      req.writes.length <= 32 &&
      Object.keys(req.versions ?? {}).length <= 32,
  );
  for (const [path, version] of Object.entries(req.versions ?? {})) {
    const row = (await read(path)).rows[0];
    ok((row?.version ?? null) === version, 'aborted');
  }
  const writes = req.writes;
  const registration = writes.find((w) => w.path === session && w.mode === 'set');
  if (registration) {
    const id = registration.data.uid;
    ok(valid(id) && !uid && writes.length === 2);
    const entry = writes.find((w) => w.path === 'users/' + id && w.mode === 'set');
    ok(entry && entry.data.uid === id && entry.data.authUid === auth && !(await load(entry.path)));
    ok(Buffer.byteLength(JSON.stringify(entry.data)) <= 16384);
    const u = patch({}, entry.data, now);
    ok(u.uid === id && u.authUid === auth && (!u.blockedUsers || Array.isArray(u.blockedUsers)));
    if (owner && profile?.authUid === auth) await erase(sql, owner, auth, now);
    u.createdAtMs = now;
    u.createdAt = stamp(now);
    ok(
      u.autoDeleteDuration === null ||
        (Number.isSafeInteger(u.autoDeleteDuration) && u.autoDeleteDuration >= 30000),
    );
    u.expiresAt = u.autoDeleteDuration === null ? null : now + u.autoDeleteDuration;
    u.isTemporary = u.expiresAt !== null;
    delete u.personalTimers;
    await put(sql, entry.path, u);
    await put(sql, session, { uid: id });
    return {};
  }
  ok(uid);
  if (writes.some((w) => w.path === session && w.mode === 'delete')) {
    ok(writes.length === 2 && writes.some((w) => w.path === 'users/' + uid && w.mode === 'delete'));
    await erase(sql, uid, auth, now);
    return {};
  }
  for (const { path, mode, data } of writes) {
    const parts = pathParts(path),
      [kind, id, , mid] = parts;
    ok(parts.length % 2 === 0 && ['set', 'update', 'delete'].includes(mode));
    const old = await load(path),
      del = mode === 'delete';
    if (mode === 'update') ok(old);
    const next = del ? {} : patch(mode === 'set' ? {} : old, data, now);
    const only = (...names) => Object.keys(data ?? {}).every((k) => names.includes(k));
    const ownKeys = ['clearedAt', 'readThrough', 'deliveredThrough', 'participantsDetails'].map(
      (k) => k + '.' + uid,
    );
    if (kind === 'users') {
      ok(!next.blockedUsers || Array.isArray(next.blockedUsers));
      ok(
        id === uid &&
          mode === 'update' &&
          only(
            'displayName',
            'username',
            'photoURL',
            'avatarAnimal',
            'blockedUsers',
            'isPublic',
            'autoDeleteDuration',
            'isTemporary',
            'expiresAt',
            'disappearingDuration',
            'deletingAccount',
            'setPersonalTimer',
          ),
      );
      if ('setPersonalTimer' in data) {
        ok(only('setPersonalTimer') && old.isTemporary === false && old.expiresAt === null);
        const {chatId, duration} = data.setPersonalTimer;
        ok(valid(chatId) && (duration === null || (Number.isSafeInteger(duration) && duration >= 30000 && duration <= 86400000)));
        if (chatId !== 'global') {
          const room = await load('chats/' + chatId);
          ok(member(room, uid) && approved(room));
        }
        delete next.setPersonalTimer;
        // Changing the global default resets overrides. No old history is enrolled.
        next.personalTimers = chatId === 'global' ? {} : {...old.personalTimers};
        next.personalTimers[chatId] = { duration, since: now };
      }
      if (['expiresAt', 'isTemporary', 'autoDeleteDuration'].some((k) => k in data)) {
        const duration = next.autoDeleteDuration;
        ok(duration === null || (Number.isSafeInteger(duration) && duration >= 30000));
        if (old.isTemporary !== (duration !== null)) delete next.personalTimers;
        next.isTemporary = duration !== null;
        next.expiresAt = duration === null ? null : now + duration;
      }
    } else if (kind === 'pushDevices') ok(id === auth && (del || next.uid === uid));
    else if (kind === 'calls') {
      const c = await load('chats/' + (old ?? next).chatId);
      ok(member(c, uid) && approved(c) && !c.archived && (await contact(c)));
      ok(
        !del &&
          Array.isArray(next.participants) &&
          next.participants.every((p) => member(c, p)) &&
          member(c, next.callerId) &&
          (!next.receiverId || member(c, next.receiverId)),
      );
      ok(
        old
          ? member(old, uid) &&
              next.callerId === old.callerId &&
              next.chatId === old.chatId &&
              next.receiverId === old.receiverId
          : next.callerId === uid,
      );
    } else if (kind === 'chats' && parts.length === 2) {
      if (!old) {
        ok(
          mode === 'set' &&
            member(next, uid) &&
            Array.isArray(next.participants) &&
            next.participants.every(valid) &&
            next.participants.length <= 50,
        );
        ok(new Set(next.participants).size === next.participants.length);
        if (next.type === 'dm') {
          const [first, other] = next.participants;
          ok(first === uid && next.participants.length <= 2);
          if (other) {
            ok(
              other !== uid &&
                next.requestSenderId === uid &&
                next.requestReceiverId === other &&
                (await contact(next)),
            );
            ok(
              next.requestStatus === 'pending' ||
                (next.requestStatus === 'accepted' && (await load('users/' + other)).isPublic === true),
            );
          }
        } else ok(next.type === 'group' && next.createdBy === uid && typeof next.groupCode === 'string');
      } else if (del) {
        ok(member(old, uid) && old.type === 'dm' && old.requestStatus === 'pending' && !approved(old));
      } else if (!member(old, uid)) {
        ok(
          mode === 'update' &&
            old.type === 'group' &&
            old.groupCode &&
            data.lastJoinCode === old.groupCode &&
            only('participants', 'lastJoinCode', 'lastJoinAt') &&
            same(next.participants, [...old.participants, uid]),
        );
      } else {
        ok(mode === 'update');
        if ('requestStatus' in data) {
          ok(
            old.requestStatus === 'pending' &&
              next.requestStatus === 'accepted' &&
              only('requestStatus', 'acceptedAt', 'lastMessage', 'lastMessageAt') &&
              (old.requestReceiverId === uid ||
                (await load('users/' + old.requestReceiverId))?.isPublic === true),
          );
        } else {
          ok(
            only(
              'lastMessage',
              'lastMessageAt',
              'blockedBy',
              'disappearingDuration',
              'participants',
              'groupCode',
              'name',
              'createdBy',
              ...ownKeys,
            ),
          );
          if ('blockedBy' in data)
            ok(
              Array.isArray(next.blockedBy) &&
                same(
                  next.blockedBy.filter((p) => p !== uid),
                  (old.blockedBy ?? []).filter((p) => p !== uid),
                ),
            );
          if ('participants' in data)
            ok(
              old.type === 'group' &&
                next.participants.length &&
                same(
                  next.participants,
                  old.participants.filter((p) => p !== uid),
                ),
            );
          if ('createdBy' in data) ok(member(next, next.createdBy));
          if ('createdBy' in data || 'groupCode' in data)
            ok(old.type === 'group' && old.createdBy === uid);
          if ('disappearingDuration' in data)
            ok(approved(old) && (old.type === 'dm' || old.createdBy === uid));
        }
      }
    } else if (kind === 'chats') {
      const c = await load('chats/' + id);
      ok(member(c, uid) && approved(c));
      const msg = parts.length === 4 ? old : await load('chats/' + id + '/messages/' + mid);
      if (del)
        ok(
          msg?.senderId === uid && (!msg.createdAt || msg.deletedForEveryone || profile.deletingAccount),
        );
      else {
        ok(!c.archived && (await contact(c)));
        if (parts.length === 6)
          ok(
            !old &&
              msg?.senderId === uid &&
              msg.isChunked &&
              !msg.createdAt &&
              only('data', 'index') &&
              Number.isInteger(next.index) &&
              next.index >= 0 &&
              next.index < (msg.totalChunks ?? 228) &&
              parts[5] === String(next.index) &&
              typeof next.data === 'string' &&
              next.data.length <= 615424,
          );
        else if (!old) {
          ok(next.senderId === uid && next.chatId === id && (next.isChunked || next.createdAt));
          if (next.fileSize !== undefined)
            ok(
              Number.isSafeInteger(next.fileSize) &&
                next.fileSize >= 0 &&
                next.fileSize <= 100 * 1024 * 1024,
            );
          if (next.totalChunks !== undefined)
            ok(Number.isInteger(next.totalChunks) && next.totalChunks > 0 && next.totalChunks <= 228);
          if (next.createdAt) next.createdAt = stamp(now);
          else next.uploadStartedAt = now;
        } else {
          if ('deletedFor' in data)
            ok(
              Array.isArray(next.deletedFor) &&
                same(next.deletedFor, [...new Set([...(old.deletedFor ?? []), uid])]),
            );
          ok(
            mode === 'update' &&
              (only('reactions', 'deletedFor', 'isPinned') ||
                (old.senderId === uid &&
                  ((only('createdAt') && !old.createdAt && data.createdAt?.$op === 'now') ||
                    (only(
                      'deletedForEveryone',
                      'text',
                      'imageUrl',
                      'videoUrl',
                      'fileUrl',
                      'audioUrl',
                      'code',
                      'codeTitle',
                      'textContent',
                      'thumbnailUrl',
                    ) &&
                      next.deletedForEveryone === true)))),
          );
        }
      }
    } else ok(false);
    if (parts.length === 4 && old?.isChunked && !old.createdAt && next.createdAt && old.totalChunks) {
      const { rows } = await sql.query('SELECT count(*) AS n FROM chat120_docs WHERE parent=$1', [
        path + '/chunks',
      ]);
      ok(Number(rows[0].n) === old.totalChunks);
      delete next.uploadStartedAt;
    }
    if (parts.length===4 && !del && !old?.createdAt) {
      delete next.personalExpiry;
      if (next.createdAt && profile.isTemporary === false) {
        const timer = profile.personalTimers?.[id] ?? profile.personalTimers?.global;
        if (timer?.duration) next.personalExpiry = { due:now+timer.duration, since:timer.since };
      }
    }
    if (parts.length === 4 && next.deletedForEveryone)
      await sql.query('DELETE FROM chat120_docs WHERE parent=$1', [path + '/chunks']);
    if (del) await drop(sql, path);
    else {
      const bytes = Buffer.byteLength(JSON.stringify(next));
      ok(bytes <= 2000000);
      const extra = bytes - (old ? Buffer.byteLength(JSON.stringify(old)) : 0);
      const estimate =
        !old && parts.length === 4 && next.isChunked && next.fileSize
          ? Math.ceil((next.fileSize * 4) / 3)
          : 0;
      await checkCapacity(sql, Math.max(extra, estimate));
      await put(sql, path, next);
    }
  }
  return {};
}

// All expiry operations share the same database transaction as account removal.
// Work on message keys only. Do not download file contents to the scheduler.
async function removeMessages(sql, paths) {
  for (let offset = 0; offset < paths.length; offset += 500) {
    const page = paths.slice(offset, offset + 500);
    await sql.query(
      `UPDATE chat120_docs AS c SET body=c.body-'lastMessage', version=DEFAULT
         FROM chat120_docs AS m
         WHERE m.path=ANY($1::text[]) AND c.path=split_part(m.path,'/messages/',1)
           AND c.body->'lastMessageAt'=m.body->'createdAt'`,
      [page],
    );
    await sql.query('DELETE FROM chat120_docs WHERE path=ANY($1::text[]) OR parent=ANY($2::text[])', [
      page,
      page.map((path) => path + '/chunks'),
    ]);
  }
}
async function erase(sql, uid, auth) {
  await eraseProfiles(sql, [{ uid, authUid: auth }]);
}

// All writers hold the same transaction lock. Only sender-owned content is
// removed, even if the sender has already left a shared conversation.
async function eraseProfiles(sql, profiles) {
  if (!profiles.length) return;
  const ids = profiles.map((u) => u.uid);
  const gone = new Set(ids);
  const authored = await sql.query(
    "SELECT path FROM chat120_docs WHERE parent LIKE 'chats/%/messages' AND body->>'senderId'=ANY($1::text[])",
    [ids],
  );
  await removeMessages(
    sql,
    authored.rows.map((row) => row.path),
  );
  const chats = await sql.query(
    `SELECT c.path,c.body,EXISTS(SELECT 1 FROM chat120_docs m WHERE m.parent=c.path||'/messages') AS remaining
       FROM chat120_docs c WHERE c.parent='chats' AND
       ((c.body->'participants') ?| $1::text[] OR (c.body->'participantsDetails') ?| $1::text[]
        OR (c.body->'readThrough') ?| $1::text[] OR (c.body->'deliveredThrough') ?| $1::text[])`,
    [ids],
  );
  const removed = profiles.map((u) => 'users/' + u.uid);
  const updates = [];
  for (const { path, body: c, remaining } of chats.rows) {
    c.participants = c.participants.filter((id) => !gone.has(id));
    if ((!c.participants.length || c.requestStatus === 'pending') && !remaining) {
      removed.push(path);
      continue;
    }
    for (const key of ['readThrough', 'deliveredThrough', 'clearedAt', 'participantsDetails']) {
      if (c[key] && typeof c[key] === 'object')
        for (const id of Object.keys(c[key])) if (gone.has(id)) delete c[key][id];
    }
    if (gone.has(c.createdBy)) c.createdBy = c.participants[0];
    if (c.type === 'dm') {
      c.archived = true;
      c.name = 'Archived chat';
      delete c.requestSenderId;
      delete c.requestReceiverId;
      delete c.blockedBy;
      delete c.lastMessage;
    }
    updates.push({ path, body: c });
  }
  if (updates.length)
    await sql.query(
      `UPDATE chat120_docs d SET body=u.body, version=DEFAULT
       FROM jsonb_to_recordset($1::jsonb) AS u(path text, body jsonb) WHERE d.path=u.path`,
      [JSON.stringify(updates)],
    );
  await sql.query(
    `DELETE FROM chat120_docs WHERE path=ANY($1::text[])
       OR (parent IN ('accountSessions','pushDevices') AND body->>'uid'=ANY($2::text[]))
       OR (parent='calls' AND ((body->'participants') ?| $2::text[]
            OR body->>'callerId'=ANY($2::text[]) OR body->>'receiverId'=ANY($2::text[])))`,
    [removed, ids],
  );
  return authored.rows.length;
}

export async function cleanup(sql, now = Date.now()) {
  const result = { profiles: 0, messages: 0 };
  // Only discard abandoned drafts that were never published. Completed files
  // use the sender's lifetime and timer, including Off and permanent accounts.
  const drafts = await sql.query(
    "SELECT path FROM chat120_docs WHERE parent LIKE 'chats/%/messages' AND NOT (body ? 'createdAt') AND body->'isChunked'='true'::jsonb AND body->>'senderId' IN (SELECT body->>'uid' FROM chat120_docs WHERE parent='users' AND body->'isTemporary'='true'::jsonb) AND jsonb_typeof(body->'uploadStartedAt')='number' AND body->'uploadStartedAt' <= to_jsonb($1::bigint)",
    [now - 86400000],
  );
  await removeMessages(
    sql,
    drafts.rows.map((row) => row.path),
  );
  const users = await sql.query(
    "SELECT body FROM chat120_docs WHERE parent='users' AND (body->'isTemporary'='true'::jsonb OR body ? 'personalTimers')",
  );
  const expired = [],
    active = new Map();
  for (const { body: u } of users.rows) {
    if (u.isTemporary === false && u.expiresAt === null && u.personalTimers && valid(u.uid)) {
      active.set(u.uid, u.personalTimers);
      continue;
    }
    if (u.isTemporary !== true || !valid(u.uid) || !Number.isSafeInteger(u.expiresAt) || u.expiresAt <= 0) continue;
    if (u.expiresAt <= now) expired.push(u);
    else if (u.isPublic === true && u.disappearingDuration !== null)
      active.set(u.uid, u.disappearingDuration ?? 7200000);
  }
  if (expired.length) {
    result.messages = await eraseProfiles(sql, expired);
    result.profiles = expired.length;
  }
  if (!active.size) return result;
  const sent = await sql.query(
    `SELECT m.path,m.body->>'senderId' AS sender,m.body->'createdAt' AS created,m.body->'personalExpiry' AS personal,
            c.body->'disappearingDuration' AS timer,c.body ? 'disappearingDuration' AS custom
       FROM chat120_docs m JOIN chat120_docs c ON c.path=split_part(m.path,'/messages/',1)
      WHERE m.parent LIKE 'chats/%/messages' AND m.body->>'senderId'=ANY($1::text[]) AND m.body ? 'createdAt'`,
    [[...active.keys()]],
  );
  const due = sent.rows.filter(({ path, sender, created, timer, custom, personal }) => {
    const preference = active.get(sender);
    if (typeof preference === 'object') {
      const setting = preference[path.split('/')[1]] ?? preference.global;
      return !!setting?.duration && personal?.since === setting.since &&
        Number.isSafeInteger(personal?.due) && personal.due <= now;
    }
    const duration = custom ? timer : active.get(sender);
    return Number.isSafeInteger(duration) && duration >= 30000 && created?.$time + duration <= now;
  });
  await removeMessages(
    sql,
    due.map((row) => row.path),
  );
  result.messages += due.length;
  return result;
}
