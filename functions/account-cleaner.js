import { createHash } from 'node:crypto';

const root = 'projects/project-d3d7fc7d-5f32-438f-91e/databases/ai-studio-2d9d38e8-af84-433d-a0ab-3711b8457c48/documents';
const id = d => d.name.split('/').at(-1);
const strings = value => (value?.arrayValue?.values ?? []).map(v => v.stringValue);
const text = stringValue => ({ stringValue });
const array = values => ({ arrayValue: { values: values.map(text) } });
const digest = items => createHash('sha256').update(items.sort().join(',')).digest('hex');

// This is an operator tool. The scheduled job never receives a name or forced ID.
export async function planCleanup(client, { now } = {}) {
  async function list(collectionId, fields, allDescendants = false) {
    const { body } = await client.post('/' + root + ':runQuery', { structuredQuery: {
      from: [{ collectionId, allDescendants }],
      select: { fields: fields.map(fieldPath => ({ fieldPath })) },
    } });
    if (!Array.isArray(body) || body.some(row => row.error)) throw Error('Incomplete Firestore query');
    if (collectionId === 'users' && now === undefined) {
      now = Date.parse(body.find(row => row.readTime)?.readTime);
      if (!Number.isFinite(now)) throw Error('Server clock unavailable. No changes made.');
    }
    return body.filter(row => row.document).map(row => row.document);
  }

  const users = await list('users', ['expiresAt', 'blockedUsers', 'isTemporary']);
  const targets = users.filter(user => {
    const deadline = Number(user.fields?.expiresAt?.integerValue);
    return Number.isSafeInteger(deadline) && deadline > 0 && deadline <= now &&
      (deadline === 1 || user.fields?.isTemporary?.booleanValue !== false);
  });
  const ids = new Set(targets.map(id));
  const writes = [];
  const counts = {};
  const result = () => ({
    writes, counts, ids: [...ids], selection: digest([...ids]),
    fingerprint: digest(writes.map(w => JSON.stringify(w))),
  });
  if (!ids.size) return result();

  function write(doc, changes) {
    if (!doc.name.startsWith(root + '/') || !doc.updateTime) throw Error('Unexpected Firestore record');
    const type = doc.name.split('/').at(-2);
    if (changes && !Object.keys(changes).length) return;
    const action = changes ? {
      update: { name: doc.name, fields: Object.fromEntries(Object.entries(changes).filter(([, v]) => v !== undefined)) },
      updateMask: { fieldPaths: Object.keys(changes) },
    } : { delete: doc.name };
    writes.push({ ...action, currentDocument: { updateTime: doc.updateTime } });
    const key = (changes ? 'updated_' : 'deleted_') + type;
    counts[key] = (counts[key] || 0) + 1;
  }

  function stripList(changes, fields, key) {
    const old = strings(fields[key]);
    if (old.some(x => ids.has(x))) changes[key] = array(old.filter(x => !ids.has(x)));
  }
  function stripMap(changes, fields, key) {
    const map = fields[key]?.mapValue?.fields ?? {};
    if (Object.keys(map).some(k => ids.has(k))) {
      changes[key] = { mapValue: { fields: Object.fromEntries(Object.entries(map).filter(([k]) => !ids.has(k))) } };
    }
  }

  const messages = (await list('messages', ['senderId', 'deletedFor', 'reactions'], true))
    .filter(m => /^chats\/[^/]+\/messages\/[^/]+$/.test(m.name.slice(root.length + 1)));
  const owned = new Set(messages.filter(m => ids.has(m.fields?.senderId?.stringValue)).map(m => m.name));
  const retainedChats = new Set(messages.filter(m => !owned.has(m.name)).map(m => m.name.split('/messages/')[0]));
  for (const chunk of await list('chunks', ['index'], true)) {
    if (owned.has(chunk.name.split('/').slice(0, -2).join('/'))) write(chunk);
  }
  for (const message of messages) {
    if (owned.has(message.name)) { write(message); continue; }
    const changes = {};
    const fields = message.fields ?? {};
    stripList(changes, fields, 'deletedFor');
    const reactions = fields.reactions?.mapValue?.fields ?? {};
    const removed = {};
    for (const emoji of Object.keys(reactions)) stripList(removed, reactions, emoji);
    if (Object.keys(removed).length) changes.reactions = { mapValue: { fields: { ...reactions, ...removed } } };
    write(message, changes);
  }

  for (const chat of await list('chats', ['type','participants','participantsDetails','createdBy','blockedBy','clearedAt','deliveredThrough','readThrough','requestSenderId','requestReceiverId'])) {
    const fields = chat.fields ?? {};
    const participants = strings(fields.participants);
    const remaining = participants.filter(x => !ids.has(x));
    const changes = {};
    for (const key of ['participantsDetails','clearedAt','deliveredThrough','readThrough']) stripMap(changes, fields, key);
    stripList(changes, fields, 'blockedBy');
    if (remaining.length !== participants.length) {
      if (!remaining.length) {
        if (retainedChats.has(chat.name)) throw Error('Review shared history before deleting a chat');
        write(chat);
        continue;
      }
      if (remaining.some(x => !x)) throw Error('Unexpected participant format');
      changes.participants = array(remaining);
      changes.lastMessage = undefined;
      if (fields.type?.stringValue === 'dm') {
        if (!retainedChats.has(chat.name)) { write(chat); continue; }
        Object.assign(changes, { archived: { booleanValue: true }, name: text('Archived chat'),
          requestSenderId: undefined, requestReceiverId: undefined });
      }
    }
    if (ids.has(fields.createdBy?.stringValue)) changes.createdBy = remaining.length ? text(remaining[0]) : undefined;
    write(chat, changes);
  }
  for (const call of await list('calls', ['callerId','receiverId','participants'])) {
    const fields = call.fields ?? {};
    if (ids.has(fields.callerId?.stringValue) || ids.has(fields.receiverId?.stringValue)) write(call);
    else {
      const changes = {};
      stripList(changes, fields, 'participants');
      write(call, changes);
    }
  }
  for (const collection of ['accountSessions','pushDevices']) {
    for (const record of await list(collection, ['uid'])) if (ids.has(record.fields?.uid?.stringValue)) write(record);
  }
  for (const user of users) {
    if (ids.has(id(user))) write(user);
    else {
      const changes = {};
      stripList(changes, user.fields ?? {}, 'blockedUsers');
      write(user, changes);
    }
  }
  return result();
}

export async function commitCleanup(client, options, expected) {
  const plan = await planCleanup(client, options);
  if (!plan.writes.length || plan.fingerprint !== expected) throw Error('Selection changed. Review a fresh preview.');
  if (plan.writes.length > 450 || Buffer.byteLength(JSON.stringify(plan.writes)) > 8000000) {
    throw Error('Cleanup exceeds single-commit limits. Review a smaller selection.');
  }
  const { body } = await client.post('/' + root + ':commit', { writes: plan.writes });
  if (body.writeResults?.length !== plan.writes.length) throw Error('Unexpected commit response. Verify before retrying.');
  return { counts: plan.counts, committed: body.writeResults.length };
}
