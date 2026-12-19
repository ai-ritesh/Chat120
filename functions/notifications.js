export async function sendMessageNotification(event, messaging, logger) {
  const before = event.data?.before;
  const after = event.data?.after;
  if (!after?.exists || before?.get('createdAt') || !after.get('createdAt') || after.get('deletedForEveryone')) return;
  const db = after.ref.firestore;
  const chatId = event.params.chatId;
  const chat = (await db.collection('chats').doc(chatId).get()).data();
  const sender = after.get('senderId');
  if (!chat || chat.archived || chat.retentionLocked || !chat.participants?.includes(sender)) return;

  if (chat.type === 'dm' && chat.requestStatus !== 'accepted') return;

  const createdAt = after.get('createdAt');
  const sentAt = createdAt.toMillis?.() ?? Number(createdAt);
  const recipients = await Promise.all(chat.participants.filter(uid => uid !== sender).map(async uid => {
    if (after.get('deletedFor')?.includes(uid) || chat.readThrough?.[uid]?.toMillis?.() >= sentAt ||
        chat.clearedAt?.[uid]?.toMillis?.() >= sentAt) return null;
    const profile = (await db.collection('users').doc(uid).get()).data();
    if (!profile?.authUid || profile.retentionLocked || (profile.expiresAt > 0 && profile.expiresAt <= Date.now()) ||
      profile.blockedUsers?.includes(sender)) return null;
    const ref = db.collection('pushDevices').doc(profile.authUid);
    const device = (await ref.get()).data();
    return device?.uid === uid && device.token ? { ref, token: device.token } : null;
  }));
  const tokens = [...new Set(recipients.filter(Boolean).map(device => device.token))];
  if (!tokens.length) return;
  const result = await messaging.sendEachForMulticast({
    tokens,
    data: { kind: 'chat120-message', chatId, messageId: event.params.messageId, sentAt: String(sentAt) },
    webpush: { headers: { TTL: '60' } },
  });
  if (!result.failureCount) return;
  const invalid = new Set();
  result.responses.forEach((response, index) => {
    if (['messaging/registration-token-not-registered', 'messaging/invalid-registration-token'].includes(response.error?.code)) {
      invalid.add(tokens[index]);
    }
  });
  // A browser might have refreshed its registration while delivery was in flight.
  await Promise.all(recipients.filter(device => device && invalid.has(device.token)).map(({ ref, token }) =>
    db.runTransaction(async transaction => {
      if ((await transaction.get(ref)).get('token') === token) transaction.delete(ref);
    })
  ));
  logger.warn('Chat120 notification delivery failed for some devices', { count: result.failureCount });
}
