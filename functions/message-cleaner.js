const DEFAULT_TIMER_MS = 2 * 60 * 60 * 1000;

// A deadline of 1 is the explicit account removal marker used by older clients.
export function expiredProfile(profile, now) {
  const deadline = profile?.expiresAt;
  return Number.isSafeInteger(deadline) && deadline > 0 && deadline <= now &&
    profile.isTemporary !== false;
}

export function temporaryMessageDue(profile, chat, message, uid, now) {
  // The account cleaner handles expired profiles and unfinished uploads.
  if (!profile || profile.isTemporary === false || profile.isPublic !== true ||
      !Number.isSafeInteger(profile.expiresAt) || profile.expiresAt <= now ||
      profile.disappearingDuration === null || profile.retentionLocked || profile.deletingAccount || !chat || chat.retentionLocked ||
      !message || message.senderId !== uid) return false;
  const duration = chat.disappearingDuration !== undefined ? chat.disappearingDuration :
    profile.disappearingDuration !== undefined ? profile.disappearingDuration : DEFAULT_TIMER_MS;
  const created = message.createdAt?.toMillis?.();
  return Number.isFinite(created) && Number.isSafeInteger(duration) &&
    duration >= 30000 && created + duration <= now;
}

// Re-read all three records in the transaction. A conversion to permanent,
// a changed timer or a replacement upload must invalidate the pending delete.
export async function purgeTimedMessage(db, profileRef, chatRef, messageRef, FieldValue, now) {
  return db.runTransaction(async tx => {
    const [profile, chat, message] = await tx.getAll(profileRef, chatRef, messageRef);
    if (!temporaryMessageDue(profile.data(), chat.data(), message.data(), profileRef.id, now)) return false;
    const chunks = await tx.get(messageRef.collection('chunks').select());
    if (chunks.size > 490) throw Error('Attachment exceeds atomic cleanup limit');
    for (const chunk of chunks.docs) tx.delete(chunk.ref);
    tx.delete(messageRef);
    const preview = chat.get('lastMessageAt');
    if (preview?.isEqual?.(message.get('createdAt'))) {
      tx.update(chatRef, {lastMessage: FieldValue.delete()});
    }
    return true;
  });
}

export async function purgeTemporaryMessages(db, {FieldValue, logger, budgetMs = 90000}, now = Date.now()) {
  const result = {deleted: 0, failed: 0};
  const stopAt = Date.now() + budgetMs;
  const profiles = await db.collection('users').where('expiresAt', '>', now)
    .select('expiresAt', 'isPublic', 'isTemporary', 'disappearingDuration', 'retentionLocked', 'deletingAccount').get();
  for (const profile of profiles.docs) {
    if (Date.now() >= stopAt) break;
    if (!profile.get('isPublic') || profile.get('isTemporary') === false || profile.get('disappearingDuration') === null) continue;
    const chats = await db.collection('chats').where('participants', 'array-contains', profile.id)
      .select('disappearingDuration', 'retentionLocked').get();
    for (const chat of chats.docs) {
      if (Date.now() >= stopAt) return result;
      if (chat.get('disappearingDuration') === null || chat.get('retentionLocked')) continue;
      const messages = await chat.ref.collection('messages').where('senderId', '==', profile.id)
        .select('senderId', 'createdAt').get();
      for (const message of messages.docs) {
        if (Date.now() >= stopAt) return result;
        if (!temporaryMessageDue(profile.data(), chat.data(), message.data(), profile.id, now)) continue;
        try {
          if (await purgeTimedMessage(db, profile.ref, chat.ref, message.ref, FieldValue, now)) result.deleted++;
        } catch (error) {
          result.failed++;
          logger.error('Timed message cleanup failed; will retry', { code: error?.code });
        }
      }
    }
  }
  return result;
}
