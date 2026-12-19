import { Firestore, FieldPath, FieldValue } from '@google-cloud/firestore';
import { purgeExpiredSessions } from './retention.js';
import { purgeTemporaryMessages } from './message-cleaner.js';

const env = process.env;
const local = /^(localhost|127\.0\.0\.1):\d+$/.test(env.FIRESTORE_EMULATOR_HOST ?? '');
const scheduled = env.GITHUB_ACTIONS === 'true' &&
  env.GITHUB_REPOSITORY === 'ai-ritesh/Chat120' && env.GITHUB_REF === 'refs/heads/main' &&
  env.GITHUB_EVENT_NAME === 'schedule' && env.CHAT120_CLEANUP_ENABLED === 'true';
if (!local && (env.FIRESTORE_EMULATOR_HOST || env.GITHUB_ACTIONS !== 'true')) {
  throw new Error('Outside Actions, set FIRESTORE_EMULATOR_HOST to a local emulator.');
}

const db = new Firestore({
  projectId: local ? 'demo-chat120-security' : 'project-d3d7fc7d-5f32-438f-91e',
  databaseId: 'ai-studio-2d9d38e8-af84-433d-a0ab-3711b8457c48',
});
try {
  if (local ? process.argv.includes('--test-purge') : scheduled) {
    // A failure in one pass must not suppress the other cleaner.
    for (const cleaner of [purgeExpiredSessions, purgeTemporaryMessages]) {
      try {
        const result = await cleaner(db, { FieldPath, FieldValue, logger: console, budgetMs: 90000 });
        console.log(cleaner.name, result);
        if (result.failed) process.exitCode = 1;
      } catch (error) {
        console.error(cleaner.name, error.code ?? 'failed');
        process.exitCode = 1;
      }
    }
  } else {
    const check = await db.collection('users').where('expiresAt', '>', 0)
      .where('expiresAt', '<=', Date.now()).select().limit(1).get();
    console.log('Read-only check passed. Expired sessions present:', !check.empty);
  }
} finally {
  await db.terminate();
}
