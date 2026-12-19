import { FieldPath, FieldValue, Firestore } from '@google-cloud/firestore';
import { logger } from 'firebase-functions';
import { defineString } from 'firebase-functions/params';
import { onSchedule } from 'firebase-functions/v2/scheduler';
import { onDocumentWritten } from 'firebase-functions/v2/firestore';
import { initializeApp } from 'firebase-admin/app';
import { getMessaging } from 'firebase-admin/messaging';
import { purgeExpiredSessions } from './retention.js';

const databaseId = defineString('CHAT120_DATABASE_ID', {
  default: 'ai-studio-2d9d38e8-af84-433d-a0ab-3711b8457c48',
});

const adminApp = initializeApp();

export const notifyChat120Message = onDocumentWritten({
  database: databaseId,
  document: 'chats/{chatId}/messages/{messageId}',
}, async event => {
  const before = event.data?.before;
  const after = event.data?.after;
  if (!after?.exists || before?.get('createdAt') || !after.get('createdAt') || after.get('deletedForEveryone')) return;
  const db = after.ref.firestore;
  const chatId = event.params.chatId;
  const chat = (await db.collection('chats').doc(chatId).get()).data();
  const sender = after.get('senderId');
  if (!chat || chat.archived || chat.retentionLocked || !chat.participants?.includes(sender)) return;

  const recipients = await Promise.all(chat.participants.filter(uid => uid !== sender).map(async uid => {
    const profile = (await db.collection('users').doc(uid).get()).data();
    if (!profile?.authUid || profile.retentionLocked || (profile.expiresAt > 0 && profile.expiresAt <= Date.now()) ||
      profile.blockedUsers?.includes(sender)) return null;
    const device = (await db.collection('pushDevices').doc(profile.authUid).get()).data();
    return device?.uid === uid ? device.token : null;
  }));
  const tokens = [...new Set(recipients.filter(Boolean))];
  if (!tokens.length) return;
  const result = await getMessaging(adminApp).sendEachForMulticast({
    tokens,
    data: { kind: 'chat120-message', chatId },
    webpush: { headers: { TTL: '60' } },
  });
  if (result.failureCount) logger.warn('Chat120 notification delivery failed for some devices', { count: result.failureCount });
});

export const purgeExpiredChat120Sessions = onSchedule({
  schedule: '* * * * *',
  timeZone: 'UTC',
  concurrency: 1,
  maxInstances: 1,
  timeoutSeconds: 540,
}, async () => {
  const db = new Firestore({ databaseId: databaseId.value() });
  try {
    const result = await purgeExpiredSessions(db, { FieldPath, FieldValue, logger });
    if (result.deleted || result.failed) logger.info('Chat120 retention run', result);
  } finally {
    await db.terminate();
  }
});
