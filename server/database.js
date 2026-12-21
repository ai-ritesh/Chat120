import pg from 'pg';
let pool;
export const schema = `
CREATE TABLE IF NOT EXISTS chat120_docs (
 path text PRIMARY KEY, parent text NOT NULL, body jsonb NOT NULL,
 version bigint GENERATED ALWAYS AS IDENTITY
);
ALTER TABLE chat120_docs SET (autovacuum_vacuum_threshold=20, autovacuum_vacuum_scale_factor=0.02, toast.autovacuum_vacuum_threshold=50, toast.autovacuum_vacuum_scale_factor=0.02);
CREATE INDEX IF NOT EXISTS chat120_sender ON chat120_docs((body->>'senderId')) WHERE parent LIKE 'chats/%/messages';
CREATE INDEX IF NOT EXISTS chat120_parent ON chat120_docs(parent,path);
CREATE UNIQUE INDEX IF NOT EXISTS chat120_owner ON chat120_docs((body->>'authUid')) WHERE parent='users';
CREATE INDEX IF NOT EXISTS chat120_members ON chat120_docs USING gin((body->'participants')) WHERE parent='chats';
`;
export async function transaction(work, write = true) {
  if (!process.env.DATABASE_URL) throw Error('DATABASE_URL missing');
  const url = new URL(process.env.DATABASE_URL);
  if (url.hostname.endsWith('.neon.tech')) url.searchParams.set('sslmode', 'verify-full');
  pool ??= new pg.Pool({
    connectionString: url.href,
    max: 3,
    idleTimeoutMillis: 10000,
    connectionTimeoutMillis: 8000,
  });
  const sql = await pool.connect();
  try {
    await sql.query(write ? 'BEGIN' : 'BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY');
    // Serialize multi-document mutations and cleanup across function instances.
    if (write) await sql.query('SELECT pg_advisory_xact_lock(120072)');
    const result = await work(sql);
    await sql.query('COMMIT');
    return result;
  } catch (e) {
    await sql.query('ROLLBACK');
    throw e;
  } finally {
    sql.release();
  }
}
if (process.argv.includes('--init-chat120')) {
  await transaction((sql) => sql.query(schema));
  await pool.end();
}
