import type { Database } from '../../../../packages/database/src/client';
import type { parseEnv } from '../config/env';
import { createTransport } from './transport';
import { processMail } from './worker';

export function startMailWorker(db: Database, env: ReturnType<typeof parseEnv>) {
  const transport = createTransport(env);
  let pending: Promise<unknown> | undefined;
  const timer = setInterval(() => {
    if (pending) return;
    pending = processMail(db, env.OUTBOX_ENCRYPTION_KEY, env.SMTP_FROM, mail => transport.sendMail(mail))
      .catch(() => console.error('Mail worker unavailable'))
      .finally(() => { pending = undefined; });
  }, 2000);
  return async () => {
    clearInterval(timer);
    await pending;
    transport.close();
  };
}
