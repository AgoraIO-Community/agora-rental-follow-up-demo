import { citiesFor, stateFor, parseArea } from './markets';
import type { Home } from './homes';
import { createHash } from 'node:crypto';
import { homeRedis, unavailable } from './home-redis';

type Filters = { area: string; maxPrice: number; beds: number };
function record(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' ? (value as Record<string, unknown>) : {};
}
function label(value: unknown) {
  return typeof value === 'string' && /^[\p{L}\p{N} .,'#&()-]{1,80}$/u.test(value)
    ? value.trim()
    : '';
}
function numeric(value: unknown) {
  return (typeof value === 'number' || typeof value === 'string') &&
    /^\d{1,10}(\.\d{1,2})?$/.test(String(value))
    ? Number(value)
    : null;
}

function home(row: unknown, filters: Filters): Home | undefined {
  const listing = record(row);
  const address = record(listing.address);
  const details = record(listing.details);
  const city = parseArea(label(address.city));
  const state = label(address.state).toLowerCase();
  const states = { CA: ['ca', 'california'], NY: ['ny', 'new york'], NJ: ['nj', 'new jersey'] };
  const price = numeric(listing.listPrice);
  const beds = numeric(details.numBedrooms);
  const baths = numeric(details.numBathrooms);
  const mls = listing.mlsNumber;
  const image = Array.isArray(listing.images) && listing.images[0];
  if (
    listing.status !== 'A' ||
    label(listing.type).toLowerCase() !== 'sale' ||
    !city ||
    !citiesFor(filters.area).includes(city) ||
    !states[stateFor(city)].includes(state) ||
    !price ||
    (filters.maxPrice && price > filters.maxPrice) ||
    beds === null ||
    !Number.isInteger(beds) ||
    beds < filters.beds ||
    baths === null ||
    typeof mls !== 'string' ||
    !/^[\w-]{1,40}$/.test(mls) ||
    typeof image !== 'string' ||
    !/^(?:[\w-]+\/)*[\w-]+\.(jpe?g|webp|png)$/i.test(image) ||
    !label(address.streetNumber) ||
    !label(address.streetName)
  )
    return;

  const street = [
    address.streetNumber,
    address.streetDirectionPrefix,
    address.streetName,
    address.streetSuffix,
    address.streetDirection,
  ]
    .map(label)
    .filter(Boolean)
    .join(' ');
  const unit = label(address.unitNumber);
  return {
    id: 'r-' + mls,
    address: unit ? street + ' #' + unit : street,
    area: city,
    price,
    beds,
    baths,
    sqft: numeric(details.sqft) || null,
    photo: 'https://cdn.repliers.io/' + image + '?class=medium',
    feature: label(details.propertyType) || 'For sale',
  };
}

// Keep responses local, but pace outbound requests across instances using the same key.
const cache = new Map<string, { expires: number; homes: Promise<Home[]> }>();
let nextRequest = 0;
export class SearchBusyError extends Error {
  constructor(readonly retryAfterMs = Math.max(0, nextRequest - Date.now())) {
    super('Sample search is busy. Please retry shortly.');
  }
}
async function pace(key: string, cooldown = 0) {
  const redis = homeRedis();
  if (!redis) return;
  const gate = 'rental-follow-up:repliers:' + createHash('sha256').update(key).digest('hex');
  const wait = await redis
    .eval(
      `
    local ttl = redis.call('PTTL', KEYS[1])
    local cooldown = tonumber(ARGV[1])
    if cooldown > 0 then
      if ttl < cooldown then redis.call('SET', KEYS[1], 1, 'PX', cooldown) end
      return 0
    end
    if ttl > 0 then return ttl end
    redis.call('SET', KEYS[1], 1, 'PX', 1000)
    return 0
  `,
      1,
      gate,
      cooldown,
    )
    .catch(unavailable);
  if (Number(wait) > 0) throw new SearchBusyError(Number(wait));
}
async function load(url: string, key: string, filters: Filters) {
  await pace(key);
  const response = await fetch(url, {
    headers: { 'REPLIERS-API-KEY': key, Accept: 'application/json' },
    signal: AbortSignal.timeout(4500),
    redirect: 'error',
    cache: 'no-store',
  }).catch(() => {
    throw new Error('Property search is unavailable. Please retry.');
  });
  if (response.status === 429) {
    const retry = response.headers.get('retry-after');
    const seconds = retry && /^\d+$/.test(retry) ? Number(retry) : 0;
    nextRequest = Math.max(
      nextRequest,
      seconds ? Date.now() + seconds * 1000 : Date.parse(retry || '') || Date.now() + 1000,
    );
    await pace(key, nextRequest - Date.now());
    throw new SearchBusyError();
  }
  if (!response.ok) throw new Error('Property search failed. Check sample access and retry.');
  const data = record(await response.json().catch(() => null));
  if (!Array.isArray(data.listings)) throw new Error('Invalid property search response.');
  const homes = new Map<string, Home>();
  for (const listing of data.listings) {
    const item = home(listing, filters);
    if (item) homes.set(item.id, item);
    if (homes.size === 12) break;
  }
  return [...homes.values()];
}

export async function searchRepliers(filters: Filters): Promise<Home[]> {
  const key = process.env.REPLIERS_API_KEY?.trim();
  if (!key) throw new Error('Repliers sample access is not configured.');
  const { maxPrice, beds } = filters;
  const area = parseArea(filters.area);
  if (
    !area ||
    !Number.isSafeInteger(maxPrice) ||
    maxPrice < 0 ||
    !Number.isSafeInteger(beds) ||
    beds < 0
  )
    throw new Error('Invalid property search filters.');
  const params = new URLSearchParams({
    status: 'A',
    type: 'sale',
    hasImages: 'true',
    resultsPerPage: '50',
    fields: [
      'mlsNumber,status,type,listPrice,images[0]',
      'address.city,address.state,address.neighborhood',
      'address.streetNumber,address.streetName,address.streetSuffix,address.unitNumber',
      'address.streetDirectionPrefix,address.streetDirection',
      'details.numBedrooms,details.numBathrooms,details.propertyType,details.sqft',
    ].join(','),
  });
  for (const city of citiesFor(area))
    params.append('city', city === 'New York City' ? 'New York' : city);
  if (maxPrice) params.set('maxPrice', String(maxPrice));
  if (beds) params.set('minBedrooms', String(beds));
  const url = 'https://api.repliers.io/listings?' + params;
  const now = Date.now();
  for (const [id, item] of cache) if (item.expires <= now) cache.delete(id);
  const hit = cache.get(url);
  if (hit) return structuredClone(await hit.homes);
  if (now < nextRequest) throw new SearchBusyError();
  nextRequest = now + 1000;
  const homes = load(url, key, { area, maxPrice, beds }).catch((error) => {
    cache.delete(url);
    throw error;
  });
  cache.set(url, { expires: now + 30000, homes });
  return structuredClone(await homes);
}
