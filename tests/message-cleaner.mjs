import assert from 'node:assert/strict';
import {expiredProfile, temporaryMessageDue, purgeTimedMessage} from '../functions/message-cleaner.js';

const now = 10000000;
const temporary = {isTemporary:true,isPublic:true,expiresAt:now+60000};
const permanent = {isTemporary:false,isPublic:true,expiresAt:null};
const old = {toMillis:()=>now-60000};
const message = {createdAt:old,senderId:'temp',isChunked:true};
const chat = {disappearingDuration:30000,lastMessageAt:{isEqual:value=>value===old}};
const due = (owner, room=chat, item=message) => temporaryMessageDue(owner,room,item,'temp',now);
assert(due(temporary));
assert(!due(permanent));
assert(!due({...temporary,disappearingDuration:null},chat));
assert(!expiredProfile({...permanent,expiresAt:1},now));
assert(!due({...temporary,isPublic:false}));
assert(!due({...temporary,isTemporary:false}));
assert(!due(temporary,{disappearingDuration:null}));
assert(!due(temporary,{}));
assert(due({...temporary,disappearingDuration:30000}, {}));
assert(!due(temporary,chat,{senderId:'temp'}));
assert(!due(temporary,chat,{...message,senderId:'permanent'}));
assert(!due(temporary,chat,{...message,createdAt:{toMillis:()=>now-100}}));
assert(!expiredProfile(permanent,now));
assert(!expiredProfile({...permanent,expiresAt:now-1},now));
assert(!expiredProfile({expiresAt:0},now));
assert(expiredProfile({...temporary,expiresAt:now},now));
assert(expiredProfile({expiresAt:1},now));

let sender = permanent;
const changes = [];
const snapshot = data => ({data:()=>data,get:key=>data[key]});
const db = {runTransaction: run => run({
  getAll: async () => [snapshot(sender),snapshot(chat),snapshot(message)],
  get: async () => ({size:2,docs:[{ref:'chunk1'},{ref:'chunk2'}]}),
  delete: ref => changes.push(ref),
  update: (_,fields) => changes.push(fields),
})};
const ref = {collection: name => {assert.equal(name,'chunks');return {select(){}};}};
const purge = () => purgeTimedMessage(db,{id:'temp'},'chat',ref,{delete:()=>null},now);
assert.equal(await purge(),false);
assert.deepEqual(changes,[]);
sender=temporary;
assert.equal(await purge(),true);
assert.deepEqual(changes,['chunk1','chunk2',ref,{lastMessage:null}]);
console.log('Passed timer limits, private and permanent profiles, changed ownership, unfinished uploads and atomic chunk deletion.');
