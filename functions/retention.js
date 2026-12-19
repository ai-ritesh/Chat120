const PAGE_SIZE = 25;
const RUN_BUDGET_MS = 8 * 60 * 1000;

export async function purgeExpiredSessions(db, { FieldPath, FieldValue, logger, budgetMs = RUN_BUDGET_MS }, now = Date.now()) {
  const stopStartingWorkAt = Date.now() + budgetMs;
  const expiredProfiles = db.collection('users')
    .where('expiresAt', '>', 0)
    .where('expiresAt', '<=', now)
    .orderBy('expiresAt')
    .limit(PAGE_SIZE);
  const result = { deleted: 0, failed: 0 };
  let pageQuery = expiredProfiles;

  while (Date.now() < stopStartingWorkAt) {
    const page = await pageQuery.get();
    for (const profile of page.docs) {
      if (Date.now() >= stopStartingWorkAt) return result;
      try {
        if (await claimExpiredProfile(db, profile.ref, now)) {
          await purgeProfile(db, profile.ref, FieldPath, FieldValue);
          result.deleted++;
        }
      } catch (error) {
        result.failed++;
        logger.error('Chat120 session cleanup failed and will be retried', { code: error?.code });
      }
    }
    if (page.size < PAGE_SIZE) return result;
    pageQuery = expiredProfiles.startAfter(page.docs.at(-1));
  }
  return result;
}

async function claimExpiredProfile(db, profileRef, now) {
  return db.runTransaction(async transaction => {
    const profile = await transaction.get(profileRef);
    const expiresAt = profile.get('expiresAt');
    // Recheck in the transaction in case the user changed their deadline since the query.
    if (!Number.isFinite(expiresAt) || expiresAt <= 0 || expiresAt > now) return false;
    if (!profile.get('retentionLocked')) transaction.update(profileRef, { retentionLocked: true });
    return true;
  });
}

async function purgeProfile(db, profileRef, FieldPath, FieldValue) {
  const uid = profileRef.id;
  const chats = await db.collection('chats').where('participants', 'array-contains', uid).select().get();
  for (const chat of chats.docs) {
    await purgeChat(db, chat.ref, uid, FieldPath, FieldValue);
  }

  const calls = db.collection('calls');
  const callMatches = await Promise.all([
    calls.where('callerId', '==', uid).select().get(),
    calls.where('receiverId', '==', uid).select().get(),
    calls.where('participants', 'array-contains', uid).select().get(),
  ]);
  const callRefs = new Map(callMatches.flatMap(snapshot => snapshot.docs.map(call => [call.id, call.ref])));
  for (const callRef of callRefs.values()) {
    await db.recursiveDelete(callRef);
  }

  // Keep the profile, including its expiry, until the other work has succeeded.
  await db.runTransaction(async transaction => {
    const profile = await transaction.get(profileRef);
    const authUid = profile.get('authUid');
    if (typeof authUid === 'string' && authUid) {
      const sessionRef = db.collection('accountSessions').doc(authUid);
      const deviceRef = db.collection('pushDevices').doc(authUid);
      const session = await transaction.get(sessionRef);
      const device = await transaction.get(deviceRef);
      if (session.get('uid') === uid) transaction.delete(sessionRef);
      if (device.get('uid') === uid) transaction.delete(deviceRef);
    }
    transaction.delete(profileRef);
  });
}

async function purgeChat(db, chatRef, uid, FieldPath, FieldValue) {
  const disposition = await db.runTransaction(async transaction => {
    const chat = await transaction.get(chatRef);
    const participants = chat.get('participants');
    if (!Array.isArray(participants) || !participants.includes(uid)) return null;

    if (chat.get('type') === 'dm' && participants.length === 2) {
      const other = participants.find(participant => participant !== uid);
      if (other) {
        const profile = await transaction.get(db.collection('users').doc(other));
        const expiresAt = profile.get('expiresAt');
        if (profile.exists && (expiresAt === null || expiresAt === 0) && chat.get('requestStatus') === 'accepted') {
          transaction.update(chatRef, { retentionLocked: true });
          return 'archive';
        }
      }
    }
    if (chat.get('type') === 'dm' || participants.every(participant => participant === uid)) {
      transaction.update(chatRef, { retentionLocked: true });
      return 'delete';
    }
    return 'keep';
  });
  if (disposition === null) return;

  const messages = chatRef.collection('messages');
  if (disposition === 'delete') {
    // Keep the chat document until its descendants are gone, including orphaned chunks.
    await db.recursiveDelete(messages);
    await chatRef.delete();
    return;
  }

  const ownMessages = messages.where('senderId', '==', uid).select();
  while (true) {
    const page = await ownMessages.limit(PAGE_SIZE).get();
    if (page.empty) break;
    await chatRef.update({ lastMessage: FieldValue.delete() });
    for (const message of page.docs) {
      // Keep a parent document available for the next run if chunk deletion fails.
      await db.recursiveDelete(message.ref.collection('chunks'));
      await message.ref.delete();
    }
  }

  if (disposition === 'archive') {
    await chatRef.update({
      participants: FieldValue.arrayRemove(uid), archived: true, retentionLocked: FieldValue.delete(),
      name: 'Archived chat', participantsDetails: FieldValue.delete(), [`clearedAt.${uid}`]: FieldValue.delete(),
      requestSenderId: FieldValue.delete(), requestReceiverId: FieldValue.delete(), blockedBy: FieldValue.delete(),
      deliveredThrough: FieldValue.delete(), readThrough: FieldValue.delete(), lastMessage: FieldValue.delete(),
    });
    return;
  }

  await db.runTransaction(async transaction => {
    const chat = await transaction.get(chatRef);
    if (!chat.exists) return;
    const participants = chat.get('participants').filter(participant => participant !== uid);
    if (!participants.length) {
      transaction.update(chatRef, { retentionLocked: true });
      return;
    }
    const createdByExpiredUser = chat.get('createdBy') === uid;
    transaction.update(chatRef,
      'participants', FieldValue.arrayRemove(uid),
      new FieldPath('participantsDetails', uid), FieldValue.delete(),
      new FieldPath('clearedAt', uid), FieldValue.delete(),
      ...(createdByExpiredUser ? ['createdBy', participants[0], 'lastMessage', FieldValue.delete()] : []));
  });
  const remainingChat = await chatRef.get();
  if (remainingChat.get('retentionLocked')) {
    await db.recursiveDelete(messages);
    await chatRef.delete();
  }
}
