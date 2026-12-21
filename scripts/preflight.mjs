import { readFileSync } from 'node:fs';
import pg from 'pg';

const env = process.env;
const config = JSON.parse(readFileSync(new URL('../firebase-applet-config.json', import.meta.url)));
const project = env.VITE_FIREBASE_PROJECT_ID || config.projectId;
if (env.VERCEL_ENV !== 'production' && !process.argv.includes('--check')) process.exit(0);
if (!env.DATABASE_URL || env.FIREBASE_PROJECT_ID !== project) {
  throw Error('Set server DATABASE_URL and the matching FIREBASE_PROJECT_ID before deploying.');
}
if (Object.keys(env).some(key => key.startsWith('VITE_') && env[key]?.includes('postgres://') ||
  key.startsWith('VITE_') && env[key]?.includes('postgresql://'))) {
  throw Error('Database credentials must never be passed to the browser.');
}
const url = new URL(env.DATABASE_URL);
if (!url.hostname.endsWith('.neon.tech') || !url.hostname.includes('-pooler.') ||
  !['require','verify-full'].includes(url.searchParams.get('sslmode'))) {
  throw Error('Use a pooled TLS Neon connection URL.');
}
url.searchParams.set('sslmode','verify-full');
const db = new pg.Client({connectionString:url.href,connectionTimeoutMillis:12000});
try {
  await db.connect();
  await db.query('BEGIN READ ONLY');
  await db.query('SELECT path, parent, body, version FROM chat120_docs LIMIT 0');
  const check = await db.query(`SELECT
    has_table_privilege(current_user,'chat120_docs','SELECT') AND
    has_table_privilege(current_user,'chat120_docs','INSERT') AND
    has_table_privilege(current_user,'chat120_docs','UPDATE') AND
    has_table_privilege(current_user,'chat120_docs','DELETE') AS allowed,
    pg_database_size(current_database()) AS bytes, current_setting('autovacuum') AS vacuum`);
  if (!check.rows[0].allowed || check.rows[0].vacuum !== 'on') throw Error();
  await db.query('ROLLBACK');
  console.log('Neon table, permissions and autovacuum verified. Database bytes',check.rows[0].bytes);
} catch (error) {
  console.error('Neon preflight failed. Check connectivity, table initialization and permissions.',error.code ?? '');
  process.exitCode=1;
} finally {
  await db.end();
}
