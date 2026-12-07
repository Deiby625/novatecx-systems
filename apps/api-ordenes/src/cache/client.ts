import { createClient } from 'redis';

const TIMEOUT_MS = 100;
const COOLDOWN_MS = 30_000;

/** Optional acceleration for public reference catalogs only. Never an authorization source. */
export function createOptionalCache(url?: string, now: () => number = Date.now) {
  let client: ReturnType<typeof createClient> | undefined;
  let retryAt = 0;
  let busy = false;
  let closed = false;

  function disconnect() {
    const previous = client;
    client = undefined;
    if (previous?.isOpen) previous.destroy();
  }
  function fail() {
    retryAt = now() + COOLDOWN_MS;
    disconnect();
  }
  async function execute<T>(key: string, fallback: T, command: (connection: ReturnType<typeof createClient>) => Promise<T>): Promise<T> {
    // Only explicitly public, non-personal reference data may enter this cache.
    if (!url || closed || busy || now() < retryAt || !/^catalog:[a-z0-9:_-]{1,120}$/.test(key)) return fallback;
    busy = true;
    let timer: ReturnType<typeof setTimeout> | undefined;
    try {
      const deadline = new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error('Cache deadline exceeded')), TIMEOUT_MS);
      });
      const operation = async () => {
        if (!client) {
          client = createClient({ url, disableOfflineQueue: true, socket: { connectTimeout: TIMEOUT_MS, reconnectStrategy: false } });
          // Connection errors must never become unhandled events or expose credentials.
          client.on('error', () => {});
        }
        const connection = client;
        if (!connection.isReady) await connection.connect();
        // The deadline may have destroyed this connection while connect was resolving.
        if (client !== connection || closed) return fallback;
        return command(connection);
      };
      return await Promise.race([operation(), deadline]);
    } catch {
      fail();
      return fallback;
    } finally {
      if (timer) clearTimeout(timer);
      busy = false;
    }
  }

  return {
    get: (key: string) => execute<string | null>(key, null, connection => connection.get('novatecx:v1:' + key)),
    set: (key: string, value: string, ttlSeconds: number) => {
      if (!Number.isInteger(ttlSeconds) || ttlSeconds < 1 || ttlSeconds > 300 || Buffer.byteLength(value) > 65_536) return Promise.resolve(false);
      return execute(key, false, async connection => (await connection.set('novatecx:v1:' + key, value, { EX: ttlSeconds })) === 'OK');
    },
    status: () => !url ? 'disabled' : closed ? 'closed' : now() < retryAt ? 'open' : 'available',
    close: () => { closed = true; disconnect(); },
  };
}
