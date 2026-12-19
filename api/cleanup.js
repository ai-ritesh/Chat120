import { handleSchedule } from '@vercel/schedules';
import { getVercelOidcToken } from '@vercel/oidc';
import { IdentityPoolClient } from 'google-auth-library';
import { Firestore, FieldPath, FieldValue } from '@google-cloud/firestore';
import { purgeExpiredSessions } from '../functions/retention.js';
import { purgeTemporaryMessages } from '../functions/message-cleaner.js';

export const POST = handleSchedule(async ({ name }) => {
  if (name !== 'cleanup' || process.env.VERCEL_ENV !== 'production' || process.env.FIRESTORE_EMULATOR_HOST) {
    throw new Error('Expected production cleanup schedule');
  }
  const authClient = new IdentityPoolClient({
    audience: '//iam.googleapis.com/projects/458214610628/locations/global/workloadIdentityPools/chat120-vercel/providers/production',
    subject_token_type: 'urn:ietf:params:oauth:token-type:jwt',
    token_url: 'https://sts.googleapis.com/v1/token',
    subject_token_supplier: { getSubjectToken: async () => getVercelOidcToken() },
    scopes: ['https://www.googleapis.com/auth/datastore'],
  });
  const db = new Firestore({
    projectId: 'project-d3d7fc7d-5f32-438f-91e',
    databaseId: 'ai-studio-2d9d38e8-af84-433d-a0ab-3711b8457c48',
    authClient,
  });
  let failed = false;
  try {
    for (const cleaner of [purgeExpiredSessions, purgeTemporaryMessages]) {
      try {
        const result = await cleaner(db, { FieldPath, FieldValue, logger: console, budgetMs: 90000 });
        console.log(cleaner.name, result);
        if (result.failed) failed = true;
      } catch (error) {
        console.error(cleaner.name, error.code ?? 'failed');
        failed = true;
      }
    }
  } finally {
    await db.terminate();
  }
  if (failed) throw new Error('Chat120 cleanup incomplete');
});
