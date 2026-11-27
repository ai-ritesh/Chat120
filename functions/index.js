import { FieldPath, FieldValue, Firestore } from '@google-cloud/firestore';
import { logger } from 'firebase-functions';
import { defineString } from 'firebase-functions/params';
import { onSchedule } from 'firebase-functions/v2/scheduler';
import { purgeExpiredSessions } from './retention.js';

const databaseId = defineString('CHAT120_DATABASE_ID', {
  default: 'ai-studio-2d9d38e8-af84-433d-a0ab-3711b8457c48',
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
