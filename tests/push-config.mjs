import { readFileSync } from 'node:fs';
import { loadEnv } from 'vite';
import { notifyChat120Message } from '../functions/index.js';

const env = loadEnv('production', process.cwd(), 'VITE_');
const json = path => JSON.parse(readFileSync(path, 'utf8'));
const config = json('firebase-applet-config.json');
const database = env.VITE_FIREBASE_DATABASE_ID || config.firestoreDatabaseId;
const key = env.VITE_FIREBASE_VAPID_KEY?.trim();
const trigger = notifyChat120Message.__endpoint.eventTrigger;
const checks = [
  ['Firebase project and sender match Chat120', (env.VITE_FIREBASE_PROJECT_ID || config.projectId) === config.projectId &&
    (env.VITE_FIREBASE_MESSAGING_SENDER_ID || config.messagingSenderId) === config.messagingSenderId &&
    (env.VITE_FIREBASE_APP_ID || config.appId) === config.appId],
  ['Database matches rules and sender configuration', json('firebase.json').firestore.some(entry => entry.database === database) &&
    (process.env.CHAT120_DATABASE_ID || trigger.eventFilters.database.options.default) === database],
  ['Live messaging enabled in build', env.VITE_CHAT120_USE_EMULATORS !== 'true'],
  ['Message trigger and service worker present', trigger.eventFilterPathPatterns.document === 'chats/{chatId}/messages/{messageId}' &&
    readFileSync('public/sw.js', 'utf8').includes("addEventListener('push'")],
  ['VITE_FIREBASE_VAPID_KEY public key format', key && /^[A-Za-z0-9_-]{87}=?$/.test(key) && Buffer.from(key, 'base64url')[0] === 4],
];
for (const [name, pass] of checks) {
  console.log(pass ? 'OK' : 'CHECK', name);
  if (!pass) process.exitCode = 1;
}
