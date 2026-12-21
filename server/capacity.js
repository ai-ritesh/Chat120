// Reserve space for indexes, ordinary writes, cleanup and churn. Physical
// database size can stay high after VACUUM, so also check live row sizes.
const SOFT_LIMIT = 800_000_000;
export async function checkCapacity(sql, additionalBytes) {
  if (additionalBytes < 32768) return;
  const physical = await sql.query('SELECT pg_database_size(current_database()) AS bytes');
  if (Number(physical.rows[0].bytes) + additionalBytes < SOFT_LIMIT) return;
  const live = await sql.query(
    'SELECT coalesce(sum(pg_column_size(body)),0) AS bytes FROM chat120_docs',
  );
  if (Number(live.rows[0].bytes) + additionalBytes > SOFT_LIMIT) {
    throw Object.assign(Error('storage-full'), { reason: 'storage-full' });
  }
}
