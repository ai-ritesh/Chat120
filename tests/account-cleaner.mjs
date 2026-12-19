import assert from 'node:assert/strict';
import { planCleanup, commitCleanup } from '../functions/account-cleaner.js';

const root = 'projects/project-d3d7fc7d-5f32-438f-91e/databases/ai-studio-2d9d38e8-af84-433d-a0ab-3711b8457c48/documents';
const str = stringValue => ({stringValue});
const members = (...ids) => ({arrayValue:{values:ids.map(str)}});
const row = (path, fields) => ({name:root + '/' + path, fields, updateTime:'2026-01-01T00:00:00Z'});
const items = [
  row('users/a', {expiresAt:{integerValue:'100'}}),
  row('users/b', {displayName:str('Ritesh'),expiresAt:{nullValue:null}}),
  row('users/c', {displayName:str('Test'),expiresAt:{integerValue:'200'}}),
  row('chats/shared',{participants:members('a','b'),type:str('dm')}),
  row('chats/shared/messages/a',{senderId:str('a')}),
  row('chats/shared/messages/b',{senderId:str('b')}),
  row('chats/shared/messages/a/chunks/1',{}),
  row('chats/shared/messages/b/chunks/1',{}),
  row('chats/group',{participants:members('a','b','c'),type:str('group'),createdBy:str('a')}),
  row('pushDevices/device',{uid:str('a')}),
  row('accountSessions/session',{uid:str('b')}),
];
let commits = 0;
const client = {async post(path, data) {
  if (path.endsWith(':commit')) {
    commits++;
    assert(data.writes.every(w=>w.currentDocument.updateTime));
    return {body:{writeResults:data.writes.map(()=>({}))}};
  }
  const collection = data.structuredQuery.from[0].collectionId;
  return {body:items.filter(d=>d.name.split('/').at(-2)===collection).map(document=>({document}))};
}};
const options = {now:100};
const preview = await planCleanup(client, options);
assert.deepEqual(preview.ids,['a']);
assert.equal(preview.counts.deleted_chunks,1);
assert.equal(preview.counts.deleted_messages,1);
assert.equal(preview.counts.updated_chats,2);
assert(!preview.writes.some(w=>w.delete?.includes('/messages/b')));
assert.equal(commits,0);
await assert.rejects(commitCleanup(client, {now:201},preview.fingerprint));
assert.equal(commits,0);
await commitCleanup(client, options,preview.fingerprint);
assert.equal(commits,1);
items[0].fields.expiresAt = {nullValue:null};
await assert.rejects(commitCleanup(client,options,preview.fingerprint));
assert.equal(commits,1);
console.log('Passed expiry, permanent/future account protection, shared history, file ownership and stale preview checks.');
