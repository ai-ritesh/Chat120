import { createRequire } from 'node:module';
import { join } from 'node:path';
import { planCleanup, commitCleanup } from './account-cleaner.js';

const require = createRequire(import.meta.url);
const args = process.argv.slice(2);
const apply = args.length === 2 && args[0] === '--apply' && /^[a-f0-9]{64}$/.test(args[1]);
const scheduled = args.length === 1 && args[0] === '--scheduled';
if (args.length && !apply && !scheduled) throw Error('Use no arguments for a preview or --apply followed by the preview fingerprint.');
if (process.env.FIRESTORE_EMULATOR_HOST) throw Error('This command is for the Chat120 production database only.');

try {
  const cli = process.env.CHAT120_FIREBASE_TOOLS || 'firebase-tools';
  const auth = require(join(cli, 'lib', 'auth.js'));
  const { Client } = require(join(cli, 'lib', 'apiv2.js'));
  const account = auth.getGlobalDefaultAccount();
  if (!account) throw Error('Sign in to Firebase CLI first.');
  auth.setActiveAccount({}, account);
  const client = new Client({urlPrefix: 'https://firestore.googleapis.com', apiVersion: 'v1'});
  if (apply) {
    console.log(await commitCleanup(client, {}, args[1]));
  } else {
    const {counts, ids, fingerprint} = await planCleanup(client);
    if (scheduled && ids.length) {
      console.log(await commitCleanup(client, {}, fingerprint));
    } else {
      console.log(scheduled ? 'Scheduled check complete. Expired profiles:' : 'Preview only. Expired profiles:', ids.length);
      if (ids.length) console.log({counts, fingerprint});
    }
  }
} catch (error) {
  console.error('Cleaner stopped. Check Firebase CLI installation, login, permissions and preview.', error.code ?? error.status ?? '');
  process.exitCode = 1;
}
