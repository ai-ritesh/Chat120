import { handleSchedule } from '@vercel/schedules';
import { transaction } from '../server/database.js';
import { cleanup } from '../server/store.js';
export const POST = handleSchedule(async ({ name }) => {
  if (name !== 'cleanup' || process.env.VERCEL_ENV !== 'production')
    throw Error('Production schedule required');
  console.log('Neon cleanup', await transaction((sql) => cleanup(sql)));
});
