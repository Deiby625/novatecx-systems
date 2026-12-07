import { createDatabase } from '@novatecx/database';
import { parseEnv } from './config/env';
import { startMailWorker } from './mail/runner';

const env = parseEnv(process.env);
const { pool, db } = createDatabase(env.DATABASE_URL, 'worker');
const stop = startMailWorker(db, env);
let stopping = false;
async function shutdown() {
  if (stopping) return;
  stopping = true;
  await stop();
  await pool.end();
}
process.once('SIGTERM', () => { void shutdown(); });
process.once('SIGINT', () => { void shutdown(); });
