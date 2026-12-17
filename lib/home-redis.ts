import Redis from 'ioredis';

export class StoreUnavailable extends Error {
  constructor() {
    super('Home session storage is unavailable. Please retry.');
  }
}

const host = globalThis as typeof globalThis & { homeRedis?: Redis };
export function homeRedis() {
  const url = process.env.REDIS_URL?.trim();
  if (!url) {
    if (process.env.VERCEL_ENV || process.env.VERCEL === '1') throw new StoreUnavailable();
    return;
  }
  if (!process.env.NEXT_AGORA_APP_CERTIFICATE || !/^rediss?:\/\//.test(url))
    throw new StoreUnavailable();
  if (!host.homeRedis || host.homeRedis.status === 'end') {
    try {
      const db = new Redis(url, {
        tls: url.startsWith('rediss:') ? { servername: new URL(url).hostname } : undefined,
        connectTimeout: 4500,
        commandTimeout: 5500,
        maxRetriesPerRequest: 1,
        enableReadyCheck: false,
        retryStrategy: (attempt) => (attempt <= 2 ? 150 : null),
      });
      db.on('error', () => {
        /* Report command failures without logging connection details. */
      });
      host.homeRedis = db;
    } catch {
      throw new StoreUnavailable();
    }
  }
  return host.homeRedis;
}

export function unavailable(): never {
  throw new StoreUnavailable();
}
