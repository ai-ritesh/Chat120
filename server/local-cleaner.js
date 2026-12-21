import { transaction } from './database.js';
import { cleanup } from './store.js';

export const intervalMs = 15 * 60 * 1000;

// Runs inside the local development server. No Windows task or browser is required.
export function startCleaner(server, run = () => transaction((sql) => cleanup(sql))) {
  let running = false;
  async function tick() {
    if (running) return;
    running = true;
    try {
      console.info('Chat120 Neon cleanup', await run());
    } catch (error) {
      console.warn('Neon cleanup will retry on the next interval', error.code ?? 'failed');
    } finally {
      running = false;
    }
  }
  const timer = setInterval(tick, intervalMs);
  timer.unref();
  server.once('close', () => clearInterval(timer));
  void tick();
}
