import { purgeTemporaryMessages } from '../functions/message-cleaner.js';
import { removeAccount } from '../src/lib/removeAccount.ts';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { createRequire } from 'node:module';
import { deleteApp, initializeApp } from 'firebase/app';
import {
  arrayUnion, collection, connectFirestoreEmulator, deleteDoc, doc, getDoc, getDocs,
  getFirestore, query, runTransaction, serverTimestamp, setDoc, terminate, updateDoc, where, writeBatch,
} from 'firebase/firestore';
import { purgeExpiredSessions } from '../functions/retention.js';

const requireFunctionsDependency = createRequire(new URL('../functions/package.json', import.meta.url));
const { Firestore, FieldPath, FieldValue } = requireFunctionsDependency('@google-cloud/firestore');

const address = /^(127\.0\.0\.1|localhost):(\d+)$/.exec(process.env.FIRESTORE_EMULATOR_HOST ?? '');
assert(address, 'Set FIRESTORE_EMULATOR_HOST to a local Firestore emulator.');
const projectId = 'demo-chat120-security';
const databaseId = 'ai-studio-2d9d38e8-af84-433d-a0ab-3711b8457c48';
const suffix = randomUUID().slice(0, 8);
const clients = [];

function client(name, authenticated = true) {
  const uid = `${name}-${suffix}`;
  const authUid = `auth-${uid}`;
  const app = initializeApp({ projectId }, uid);
  const db = getFirestore(app, databaseId);
  connectFirestoreEmulator(db, address[1], Number(address[2]), authenticated ? { mockUserToken: { sub: authUid } } : {});
  const result = { uid, authUid, db, app };
  clients.push(result);
  return result;
}

async function createProfile({ uid, authUid, db }) {
  const sessionRef = doc(db, 'accountSessions', authUid);
  return runTransaction(db, async transaction => {
    const existing = await transaction.get(sessionRef);
    if (existing.exists()) {
      const profile = await transaction.get(doc(db, 'users', existing.get('uid')));
      assert.equal(profile.get('authUid'), authUid);
      return profile.id;
    }
    transaction.set(sessionRef, { uid });
    transaction.set(doc(db, 'users', uid), { uid, authUid, expiresAt: Date.now() + 120000 });
    return uid;
  });
}

const deny = promise => assert.rejects(promise, error => error.code === 'permission-denied');
const chat = (client, id) => doc(client.db, 'chats', id);
const message = (client, id) => doc(chat(client, id), 'messages', 'message');
const chunk = (client, id) => doc(message(client, id), 'chunks', '0');
const call = client => doc(client.db, 'calls', `call-${suffix}`);

try {
  const sender = client('sender');
  const receiver = client('receiver');
  const outsider = client('outsider');
  const publicUser = client('public');
  const visitor = client('visitor', false);
  await Promise.all([sender, receiver, outsider, publicUser].map(createProfile));
  assert.equal(await createProfile({ ...sender, uid: 'unused-' + suffix }), sender.uid);

  await deny(getDocs(collection(visitor.db, 'users')));
  await deny(updateDoc(doc(outsider.db, 'users', sender.uid), { expiresAt: 1 }));
  await deny(updateDoc(doc(outsider.db, 'accountSessions', outsider.authUid), { uid: sender.uid }));

  const dmId = `dm-${suffix}`;
  assert.equal((await getDoc(chat(sender, dmId))).exists(), false);
  await setDoc(chat(sender, dmId), {
    type: 'dm', participants: [sender.uid, receiver.uid], requestSenderId: sender.uid,
    requestReceiverId: receiver.uid, requestStatus: 'pending', approvalVersion: 1,
  });
  assert.equal((await getDocs(query(collection(receiver.db, 'chats'), where('participants', 'array-contains', receiver.uid)))).size, 1);
  await deny(getDoc(chat(outsider, dmId)));
  await deny(getDocs(collection(outsider.db, 'chats')));
  await deny(getDoc(chat(visitor, dmId)));

  const pendingMessage = { chatId: dmId, senderId: sender.uid, isChunked: true, type: 'file' };
  await deny(setDoc(message(sender, dmId), pendingMessage));
  await deny(updateDoc(chat(sender, dmId), { requestStatus: 'accepted', acceptedAt: serverTimestamp() }));
  await updateDoc(chat(receiver, dmId), { requestStatus: 'accepted', acceptedAt: serverTimestamp() });
  await deny(setDoc(message(receiver, dmId), pendingMessage));
  await setDoc(message(sender, dmId), pendingMessage);
  await setDoc(chunk(sender, dmId), { index: 0, data: 'YWJj' });
  const delivery = writeBatch(sender.db);
  delivery.update(message(sender, dmId), { createdAt: serverTimestamp() });
  delivery.update(chat(sender, dmId), { lastMessage: 'Attachment', lastMessageAt: serverTimestamp() });
  await delivery.commit();
  const sentAt = (await getDoc(message(receiver, dmId))).get('createdAt');
  await updateDoc(chat(receiver, dmId), { [`deliveredThrough.${receiver.uid}`]: sentAt });
  await updateDoc(chat(receiver, dmId), { [`readThrough.${receiver.uid}`]: sentAt });
  await deny(updateDoc(chat(sender, dmId), { [`readThrough.${receiver.uid}`]: null }));
  assert.equal((await getDoc(chunk(receiver, dmId))).get('data'), 'YWJj');
  await deny(getDocs(collection(message(outsider, dmId), 'chunks')));
  await deny(getDoc(message(visitor, dmId)));
  await deny(updateDoc(message(receiver, dmId), { text: 'different content' }));
  await deny(deleteDoc(message(receiver, dmId)));
  await deny(deleteDoc(chunk(outsider, dmId)));
  await updateDoc(message(receiver, dmId), { reactions: { '👍': [receiver.uid] } });
  await deny(updateDoc(message(sender, dmId), { reactions: { '👍': [] } }));
  await updateDoc(message(sender, dmId), { deletedForEveryone: true, text: '🚫 This message was deleted' });
  await deny(getDoc(chunk(receiver, dmId)));
  await deleteDoc(chunk(sender, dmId));

  await setDoc(call(sender), {
    chatId: dmId, callerId: sender.uid, receiverId: receiver.uid, participants: [sender.uid, receiver.uid],
    status: 'ringing', isGroup: false,
  });
  const incoming = await getDocs(query(collection(receiver.db, 'calls'), where('receiverId', '==', receiver.uid)));
  assert.equal(incoming.size, 1);
  await deny(getDoc(call(outsider)));
  await updateDoc(call(receiver), { status: 'active', receiverSignal: 'test signal' });
  await deny(updateDoc(call(receiver), { callerSignal: 'wrong role' }));

  const groupId = doc(collection(sender.db, 'chats')).id;
  const groupCode = `${groupId}.${randomUUID().replaceAll('-', '')}`;
  await setDoc(chat(sender, groupId), {
    type: 'group', participants: [sender.uid, receiver.uid], createdBy: sender.uid, groupCode,
  });
  await deny(getDoc(chat(outsider, groupId)));
  await deny(updateDoc(chat(receiver, groupId), { participants: arrayUnion(outsider.uid) }));
  await deny(updateDoc(chat(outsider, groupId), {
    participants: arrayUnion(outsider.uid), lastJoinCode: '', lastJoinAt: serverTimestamp(),
  }));
  await updateDoc(chat(outsider, groupId), {
    participants: arrayUnion(outsider.uid), lastJoinCode: groupCode, lastJoinAt: serverTimestamp(),
  });
  assert((await getDoc(chat(outsider, groupId))).get('participants').includes(outsider.uid));

  const immediate = {
    type: 'dm', participants: [sender.uid, publicUser.uid], requestSenderId: sender.uid,
    requestReceiverId: publicUser.uid, requestStatus: 'accepted', acceptedAt: serverTimestamp(), approvalVersion: 1,
  };
  const publicChatId = 'dm_' + [sender.uid, publicUser.uid].sort().join('_');
  await deny(setDoc(chat(sender, publicChatId), immediate));
  await updateDoc(doc(publicUser.db, 'users', publicUser.uid), { isPublic: true, expiresAt: null });
  await setDoc(chat(sender, publicChatId), immediate);
  await updateDoc(chat(publicUser, publicChatId), { [`clearedAt.${publicUser.uid}`]: serverTimestamp() });
  const attachment = (actor, id) => doc(chat(actor, publicChatId), 'messages', id);
  for (const actor of [sender, publicUser]) {
    const ref = attachment(actor, actor.uid);
    await setDoc(ref, { chatId: publicChatId, senderId: actor.uid, isChunked: true, type: 'file' });
    await setDoc(doc(ref, 'chunks', '0'), { index: 0, data: 'YWJj' });
    await updateDoc(ref, { createdAt: serverTimestamp() });
  }
  assert.equal((await getDoc(doc(attachment(sender, publicUser.uid), 'chunks', '0'))).get('data'), 'YWJj');
  await setDoc(message(publicUser, publicChatId), { chatId: publicChatId, senderId: publicUser.uid, createdAt: serverTimestamp() });
  await deny(deleteDoc(message(publicUser, publicChatId)));
  const deviceRef = doc(publicUser.db, 'pushDevices', publicUser.authUid);
  await setDoc(deviceRef, { uid: publicUser.uid, token: 'fixture', updatedAt: serverTimestamp() });
  await deny(getDoc(doc(outsider.db, 'pushDevices', publicUser.authUid)));

  await updateDoc(doc(sender.db, 'users', sender.uid), { expiresAt: 1 });
  await deny(getDoc(chat(sender, dmId)));
  const admin = new Firestore({ projectId, databaseId });
  try {
    const temporary = 'timer-' + suffix;
    const timerChat = admin.doc('chats/timer-' + suffix);
    const temporaryMessage = timerChat.collection('messages').doc('temporary');
    const permanentMessage = timerChat.collection('messages').doc('permanent');
    const oldTime = new Date(Date.now() - 7201000);
    await admin.doc('users/' + temporary).set({uid:temporary, expiresAt:Date.now()+3600000,isTemporary:true,isPublic:true});
    await timerChat.set({participants:[temporary,publicUser.uid],type:'dm',requestStatus:'accepted',
      disappearingDuration:30000, lastMessageAt:oldTime, lastMessage:'File'});
    for (const [ref, senderId] of [[temporaryMessage,temporary],[permanentMessage,publicUser.uid]]) {
      await ref.set({senderId, createdAt:oldTime, isChunked:true});
      await ref.collection('chunks').doc('0').set({index:0,data:'fixture'});
    }
    const timerResult = await purgeTemporaryMessages(admin, {FieldValue,logger:console});
    assert.equal(timerResult.failed,0);
    assert(!(await temporaryMessage.get()).exists);
    assert(!(await temporaryMessage.collection('chunks').doc('0').get()).exists);
    assert((await permanentMessage.get()).exists);
    assert((await permanentMessage.collection('chunks').doc('0').get()).exists);
    assert.equal((await timerChat.get()).get('lastMessage'), undefined);
    assert.equal((await purgeTemporaryMessages(admin,{FieldValue,logger:console})).deleted,0);
    // Simulate the exact deadline with no active browser cleaner.
    const now = Date.now();
    const profileRef = admin.doc('users/' + temporary);
    const file = timerChat.collection('messages').doc('file');
    const photo = timerChat.collection('messages').doc('photo');
    const part = file.collection('chunks').doc('0');
    const dueAt = new Date(now - 7200000);
    await timerChat.update({disappearingDuration: FieldValue.delete()});
    await file.set({type:'file', senderId:temporary, createdAt:dueAt, isChunked:true});
    await part.set({index:0, data:'fixture'});
    await photo.set({type:'image', senderId:temporary, createdAt:dueAt, imageUrl:'fixture'});
    const sweep = time => purgeTemporaryMessages(admin, {FieldValue,logger:console}, time);
    assert.equal((await sweep(now-1)).deleted, 0);
    await deny(deleteDoc(doc(publicUser.db, file.path)));
    await deny(deleteDoc(doc(publicUser.db, part.path)));
    assert.equal((await sweep(now)).deleted, 2);
    for (const ref of [photo,file,part]) assert(!(await ref.get()).exists);
    await timerChat.update({disappearingDuration:null});
    await file.set({type:'file', senderId:temporary, createdAt:dueAt, isChunked:true});
    await part.set({index:0, data:'fixture'});
    assert.equal((await sweep(now)).deleted, 0);
    assert((await part.get()).exists);
    await profileRef.update({expiresAt:now});
    const expired = await purgeExpiredSessions(admin, {FieldPath,FieldValue,logger:console}, now);
    assert.equal(expired.failed, 0);
    for (const ref of [profileRef,file,part]) assert(!(await ref.get()).exists);
    assert((await permanentMessage.get()).exists);
    assert((await permanentMessage.collection('chunks').doc('0').get()).exists);
    console.log('Passed server-only 120-minute media expiry, Off and permanent ownership.');
    const legacy = client('legacy');
    await admin.collection('users').doc(legacy.uid).set({ uid: legacy.uid, authUid: legacy.authUid, expiresAt: null });
    const profiles = collection(legacy.db, 'users');
    await deny(getDocs(profiles));
    await deny(getDocs(query(profiles, where('authUid', '==', publicUser.authUid))));
    const owned = await getDocs(query(profiles, where('authUid', '==', legacy.authUid)));
    assert.deepEqual(owned.docs.map(entry => entry.id), [legacy.uid]);
    await setDoc(doc(legacy.db, 'accountSessions', legacy.authUid), { uid: legacy.uid });
    assert((await getDoc(doc(legacy.db, 'users', legacy.uid))).exists());
    const manual = client('manual');
    await createProfile(manual);
    await updateDoc(doc(manual.db, 'users', manual.uid), { expiresAt: null, displayName: 'Ritesh', isPublic: false });
    const direct = 'manual-' + suffix;
    await setDoc(chat(manual, direct), {
      ...immediate, requestSenderId: manual.uid, participants: [manual.uid, publicUser.uid],
      participantsDetails: { [manual.uid]: { displayName: 'Ritesh' }, [publicUser.uid]: { displayName: 'Peer' } },
      name: 'Ritesh & Peer', lastMessage: 'old',
    });
    await setDoc(message(manual, direct), { senderId: manual.uid, chatId: direct, isChunked: true });
    await setDoc(chunk(manual, direct), { index: 0, data: 'YWJj' });
    await updateDoc(message(manual, direct), { createdAt: serverTimestamp() });
    const peer = doc(chat(publicUser, direct), 'messages', 'peer');
    await setDoc(peer, { senderId: publicUser.uid, chatId: direct, createdAt: serverTimestamp() });
    await deny(deleteDoc(doc(manual.db, 'accountSessions', manual.authUid)));
    await deny(updateDoc(doc(outsider.db, 'users', manual.uid), { deletingAccount: true }));
    const old = doc(chat(manual, direct), 'messages', 'old-private');
    await admin.doc(old.path).set({
      senderId: manual.uid, chatId: direct,
      createdAt: new Date(Date.now() - 3 * 3600000),
    });
    await updateDoc(doc(manual.db, 'users', manual.uid), { expiresAt: Date.now() + 3600000 });
    await deny(deleteDoc(old));
    await deny(deleteDoc(doc(chat(publicUser, direct), 'messages', 'old-private')));
    const publicToPrivate = doc(publicUser.db, 'users', publicUser.uid);
    await updateDoc(publicToPrivate, { isPublic: false, expiresAt: null });
    const contactId = 'toggle-' + suffix;
    const newChat = { ...immediate, participants: [outsider.uid, publicUser.uid], requestSenderId: outsider.uid };
    await deny(setDoc(chat(outsider, contactId), newChat));
    await updateDoc(publicToPrivate, { isPublic: true });
    await setDoc(chat(outsider, contactId), newChat);
    await updateDoc(doc(manual.db, 'users', manual.uid), { expiresAt: null });
    await removeAccount(manual.db, manual.uid, manual.authUid);
    assert.equal((await admin.doc(chunk(manual, direct).path).get()).exists, false);
    assert.equal((await admin.doc(message(manual, direct).path).get()).exists, false);
    assert.deepEqual((await admin.doc('users/' + manual.uid).get()).data(), { uid: manual.uid, expiresAt: 1 });
    assert(!(await getDoc(doc(manual.db, 'accountSessions', manual.authUid))).exists());
    assert((await getDoc(peer)).exists());
    assert(!JSON.stringify((await getDoc(chat(publicUser, direct))).data()).includes('Ritesh'));
    assert.equal(await createProfile({ ...manual, uid: 'fresh-' + suffix }), 'fresh-' + suffix);
    await deny(getDoc(chat(manual, direct)));
    const cleanup = await purgeExpiredSessions(admin, { FieldPath, FieldValue, logger: console });
    assert.equal(cleanup.failed, 0);
    assert.equal((await getDoc(chat(publicUser, publicChatId))).get('archived'), true);
    assert((await getDoc(message(publicUser, publicChatId))).exists());
    const archive = await getDoc(chat(publicUser, publicChatId));
    assert.deepEqual(archive.get('participants'), [publicUser.uid]);
    assert(archive.get('clearedAt')[publicUser.uid]);
    assert.equal((await getDoc(doc(attachment(publicUser, publicUser.uid), 'chunks', '0'))).get('data'), 'YWJj');
    assert.equal((await getDoc(attachment(publicUser, sender.uid))).exists(), false);
    const expiredChunk = doc(attachment(publicUser, sender.uid), 'chunks', '0');
    assert.equal((await admin.doc(expiredChunk.path).get()).exists, false);
    await deny(setDoc(attachment(publicUser, 'new'), {
      senderId: publicUser.uid, chatId: publicChatId, createdAt: serverTimestamp(),
    }));
    assert.equal((await purgeExpiredSessions(admin, { FieldPath, FieldValue, logger: console })).deleted, 0);
    assert((await getDoc(doc(publicUser.db, 'users', publicUser.uid))).exists());
    assert.equal((await admin.collection('users').doc(sender.uid).get()).exists, false);
  } finally {
    await admin.terminate();
  }
  console.log('Passed sign-in, private/public switching, private timers, receipts, manual deletion, clean re-registration and permanent history.');
} finally {
  await Promise.all(clients.map(async ({ db, app }) => {
    await terminate(db);
    await deleteApp(app);
  }));
}
