import { createHash } from 'node:crypto';
import { setTimeout as delay } from 'node:timers/promises';
import type Redis from 'ioredis';
import { close, createSession, sessionFor, start, type Session } from './home-session';

import { homeRedis, StoreUnavailable, unavailable } from './home-redis';

const scope = process.env.VERCEL_ENV || 'local';
const prefix = '{rental-follow-up:' + scope + ':v1}:';
const index = prefix + 'active';
const sessionKey = (id: string) => prefix + createHash('sha256').update(id).digest('hex');

// Keep the capacity index and record in the same Redis hash slot. Compare the
// entire record because a voice rotation or consent signal need not change the board revision.
const write = `
  if ARGV[1] == '' then
    redis.call('ZREMRANGEBYSCORE', KEYS[2], '-inf', ARGV[3])
    if redis.call('ZCARD', KEYS[2]) >= 500 then return -1 end
    if redis.call('EXISTS', KEYS[1]) == 1 then return 0 end
  elseif redis.call('GET', KEYS[1]) ~= ARGV[1] then
    return 0
  end
  redis.call('SET', KEYS[1], ARGV[2], 'PX', ARGV[4] - ARGV[3])
  redis.call('ZADD', KEYS[2], ARGV[4], KEYS[1])
  redis.call('EXPIRE', KEYS[2], 3601)
  return 1
`;

async function persist(db: Redis, key: string, previous: string, session: Session) {
  const now = Date.now();
  const until = Math.min(session.activeUntil ?? 0, session.expires);
  if (until <= now) throw new StoreUnavailable();
  return db
    .eval(write, 2, key, index, previous, JSON.stringify(session), now, until)
    .catch(unavailable);
}

export async function openHome(saved?: string) {
  const db = homeRedis();
  if (!db) return start(saved);
  const active = createSession(saved);
  const status = await persist(db, sessionKey(active.key), '', active.session);
  if (status !== 1) throw new StoreUnavailable();
  return active;
}

export async function closeHome(id: string) {
  const db = homeRedis();
  if (!db) return close(id);
  const key = sessionKey(id);
  await db
    .eval("redis.call('ZREM', KEYS[2], KEYS[1]); return redis.call('DEL', KEYS[1])", 2, key, index)
    .catch(unavailable);
}

// Only mutate the session here. Publish RTM updates and start agents after commit.
export async function updateHome<T>(
  id: string,
  change: (session: Session, waitForReply?: () => Promise<void>) => T | Promise<T>,
): Promise<T | undefined> {
  if (typeof id !== 'string' || !/^[a-f0-9-]{36}$/.test(id)) return;
  const db = homeRedis();
  if (!db) {
    const session = sessionFor(id);
    return session && change(session);
  }
  const key = sessionKey(id);
  const retry = Symbol('changed');
  const deadline = Date.now() + 1800;
  for (let attempt = 0; attempt < 6; attempt++) {
    const raw = await db.get(key).catch(unavailable);
    if (!raw) return;
    const session: Session = JSON.parse(raw);
    if (session.expires <= Date.now() || (session.activeUntil ?? 0) <= Date.now()) return;
    const waitForReply = async () => {
      // A different instance may receive the browser turn while this tool is waiting.
      while (Date.now() < deadline) {
        await delay(100);
        if ((await db.get(key).catch(unavailable)) !== raw) throw retry;
      }
    };
    try {
      const result = await change(session, waitForReply);
      if (JSON.stringify(session) === raw || (await persist(db, key, raw, session)) === 1)
        return result;
    } catch (error) {
      if (error !== retry) throw error;
    }
  }
  throw new StoreUnavailable();
}
