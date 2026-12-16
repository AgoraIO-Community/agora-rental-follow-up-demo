import { citiesFor, parseArea, zoneFor } from './markets';
import { randomInt, randomUUID, createHmac, timingSafeEqual } from 'node:crypto';
import type { Board, Home } from './homes';
import { initialFilters } from './homes';
import { homes, openings } from './scenario-knowledge';
import { searchRepliers } from './repliers';

type Search = { board: Board; seed: number; base: number; expires: number; follow: boolean };
type Session = Search & {
  activeUntil?: number;
  voiceUntil?: number;
  voice?: string;
  channel?: string;
  last?: string;
};
const host = globalThis as typeof globalThis & {
  homeSessions?: Map<string, Session>;
  homeSecret?: string;
};
const sessions = (host.homeSessions ??= new Map<string, Session>());
const secret = process.env.NEXT_AGORA_APP_CERTIFICATE || (host.homeSecret ??= randomUUID());
const sign = (data: string) =>
  createHmac('sha256', secret)
    .update('riley-v1/' + data)
    .digest('hex');

export function snapshot({ board, seed, base, expires }: Session) {
  const data = JSON.stringify({ board, seed, base, expires });
  return JSON.stringify({ data, signature: sign(data) });
}
function restore(value: string): Search {
  if (value.length > 200000) throw Error('Invalid saved search.');
  const { data, signature } = JSON.parse(value);
  if (
    typeof data !== 'string' ||
    typeof signature !== 'string' ||
    !/^[a-f0-9]{64}$/.test(signature) ||
    !timingSafeEqual(Buffer.from(signature), Buffer.from(sign(data)))
  )
    throw Error('Invalid saved search.');
  const previous: Search = JSON.parse(data);
  if (previous.expires <= Date.now()) throw Error('Saved search expired.');
  return { ...previous, follow: true };
}
export function start(saved?: string) {
  const now = Date.now();
  for (const [id, s] of sessions)
    if (s.expires <= now || (s.activeUntil ?? 0) <= now) sessions.delete(id);
  if (sessions.size >= 500) throw Error('Demo capacity reached.');
  const external = Boolean(process.env.REPLIERS_API_KEY?.trim());
  const session: Session = saved
    ? restore(saved)
    : {
        seed: randomInt(3),
        base: now,
        expires: now + 7 * 86400000,
        follow: false,
        board: {
          revision: 0,
          filters: initialFilters,
          results: external
            ? []
            : homes.filter((h) => citiesFor(initialFilters.area).includes(h.area)),
          source: external ? 'Repliers sample' : 'Fictional homes',
          panel: 'results',
          focus: [],
          saved: [],
          visits: [],
          slots: [],
          searched: false,
        },
      };
  if (session.follow) {
    const b = session.board;
    b.visits = b.visits.filter((v) => Date.parse(v.slot.endsAt) > now);
    b.slots = [];
    b.panel = b.visits.length ? 'receipt' : b.saved.length ? 'saved' : 'results';
    if (!openings(session.seed, new Date(session.base)).some((t) => Date.parse(t.startsAt) > now))
      session.base = now;
  }
  const key = randomUUID();
  session.activeUntil = now + 3600000;
  sessions.set(key, session);
  return { key, session };
}
export function sessionFor(key: string) {
  const session = sessions.get(key);
  return session && session.expires > Date.now() && (session.activeUntil ?? 0) > Date.now()
    ? session
    : undefined;
}
export function close(key: string) {
  sessions.delete(key);
}
export function bind(session: Session, channel: string) {
  session.channel = channel;
  session.voiceUntil = Date.now() + 600000;
  session.voice = randomUUID();
  return session.voice;
}
export function context(b: Board) {
  const compact = ({ id, address, area, price, beds, baths, sqft, feature }: Home) => ({
    id,
    address,
    area,
    price,
    beds,
    baths,
    sqft,
    feature,
  });
  return {
    revision: b.revision,
    searched: b.searched,
    filters: b.filters,
    panel: b.panel,
    suggestions: b.suggestions,
    results: b.results.map(compact),
    selected: b.focus.map(compact),
    saved: b.saved.map(compact),
    visits: b.visits.map((v) => ({ id: v.id, home: compact(v.home), slot: v.slot })),
    slots: b.slots,
  };
}
export function searchSummary(b: Board) {
  return {
    revision: b.revision,
    filters: b.filters,
    matchesByCity: Object.fromEntries(
      citiesFor(b.filters.area).map((city) => [
        city,
        b.results.filter((h) => h.area === city).length,
      ]),
    ),
    displayed: b.results.map(({ id, area, price }) => ({ id, area, price })),
    suggestions: b.suggestions,
    next: b.results.length
      ? 'Cards already show details. In one short sentence report the count and minimum price. Only discuss searched cities.'
      : 'Offer ONE suggested change and ask permission. Do not retry the same query.',
  };
}
export function callbackLine(b: Board) {
  if (b.visits.length)
    return (
      'You have a simulated tour for ' + b.visits[0].slot.label + '. Would you like to review it?'
    );
  if (b.searched && !b.results.length)
    return (
      'We found no matches in ' +
      b.filters.area +
      ' last time. Would you like to change cities or adjust the filters?'
    );
  if (b.saved.length)
    return (
      'You saved ' +
      b.saved.length +
      (b.saved.length === 1 ? ' home' : ' homes') +
      '. Shall we revisit your shortlist?'
    );
  if (b.searched)
    return (
      'Your last search found ' +
      b.results.length +
      ' options. Shall we review them or adjust the search?'
    );
  if (b.focus.length) return 'Would you like to revisit the home you opened?';
  return 'We didn’t finish a search. Shall we look for a home together?';
}

type Command = Record<string, unknown>;
export async function run(session: Session, input: Command) {
  const b = session.board;
  const { action, id, revision } = input;
  if (action === 'read') return;
  const fingerprint = JSON.stringify(input);
  if (session.last === fingerprint) return;
  if (String(revision) !== String(b.revision))
    throw Error('Selection changed. Read the current board before continuing.');
  const find = (key: unknown) => {
    const home = [...b.results, ...b.saved, ...b.focus, ...b.visits.map((v) => v.home)].find(
      (h) => h.id === key,
    );
    if (!home) throw Error('Choose an existing listing.');
    return home;
  };
  switch (action) {
    case 'search': {
      const area = parseArea(input.area);
      if (!area)
        throw Error(
          'Outside sample coverage. Try the Bay Area, South Bay, New York City or New Jersey.',
        );
      const market = citiesFor(area);
      const beds = Number(input.beds),
        maxPrice = Number(input.maxPrice);
      if (
        !Number.isInteger(beds) ||
        beds < 0 ||
        beds > 10 ||
        !Number.isInteger(maxPrice) ||
        maxPrice < 0 ||
        maxPrice > 100000000
      )
        throw Error('Choose a valid price and 0–10 bedrooms.');
      const filters = { area, beds, maxPrice };
      const results =
        b.source === 'Repliers sample'
          ? await searchRepliers(filters)
          : homes.filter(
              (h) =>
                market.includes(h.area) && h.beds >= beds && (!maxPrice || h.price <= maxPrice),
            );
      if (String(revision) !== String(b.revision))
        throw Error('A newer selection replaced this search.');
      const suggestions = [];
      if (!results.length && b.source === 'Fictional homes') {
        const eligible = homes.filter((h) => market.includes(h.area) && h.beds >= beds);
        if (eligible.length)
          suggestions.push({ ...filters, maxPrice: Math.min(...eligible.map((h) => h.price)) });
        const affordable = homes.filter(
          (h) => market.includes(h.area) && (!maxPrice || h.price <= maxPrice),
        );
        if (affordable.length)
          suggestions.push({ ...filters, beds: Math.max(...affordable.map((h) => h.beds)) });
        for (const region of ['Bay Area', 'NY / NJ']) {
          const nearby = citiesFor(region);
          if (
            market.every((c) => nearby.includes(c)) &&
            homes.some(
              (h) =>
                nearby.includes(h.area) && h.beds >= beds && (!maxPrice || h.price <= maxPrice),
            )
          )
            suggestions.push({ ...filters, area: region });
        }
      }
      Object.assign(b, {
        suggestions,
        filters,
        results: results.slice(0, 18),
        searched: true,
        focus: [],
        slots: [],
        panel: 'results',
      });
      break;
    }
    case 'detail':
      b.focus = [find(id)];
      b.panel = 'detail';
      break;
    case 'compare': {
      const group = String(input.ids)
        .split(',')
        .map((k) => k.trim());
      if (group.length < 2 || group.length > 3 || new Set(group).size !== group.length)
        throw Error('Compare two or three different listings.');
      b.focus = group.map(find);
      b.panel = 'compare';
      break;
    }
    case 'save': {
      const home = find(id);
      if (!b.saved.some((h) => h.id === id)) {
        if (b.saved.length >= 8) throw Error('Remove a saved home first.');
        b.saved.push(home);
      }
      break;
    }
    case 'remove':
      b.saved = b.saved.filter((h) => h.id !== id);
      break;
    case 'saved':
    case 'results':
      b.panel = action;
      break;
    case 'times': {
      const home = find(id);
      b.focus = [home];
      b.slots = openings(session.seed, new Date(session.base), zoneFor(home.area)).filter(
        (t) => Date.parse(t.startsAt) > Date.now() && !b.visits.some((v) => v.slot.id === t.id),
      );
      b.panel = 'times';
      break;
    }
    case 'receipt':
      b.panel = 'receipt';
      break;
    case 'book':
    case 'change':
    case 'cancel': {
      if (input.confirmed !== true && input.confirmed !== 'true')
        throw Error('Explicit confirmation required.');
      const prior = b.visits.find((v) => v.id === input.receipt);
      if (action !== 'book' && !prior) throw Error('Unknown viewing.');
      if (action === 'cancel') b.visits = b.visits.filter((v) => v !== prior);
      else {
        const home = find(id);
        const slot = b.slots.find((t) => t.id === input.slot);
        if (
          b.panel !== 'times' ||
          home.id !== b.focus[0]?.id ||
          !slot ||
          Date.parse(slot.startsAt) <= Date.now() ||
          b.visits.some((v) => v.slot.id === slot.id)
        )
          throw Error('Check available times again.');
        if (prior && action === 'change') {
          if (prior.home.id !== id) throw Error('Select the original home to change its time.');
          prior.slot = slot;
        } else {
          if (b.visits.some((v) => v.home.id === id))
            throw Error('Use change for an existing viewing.');
          b.visits.push({ id: 'V' + randomUUID().slice(0, 8), home, slot });
        }
      }
      b.slots = [];
      b.panel = 'receipt';
      break;
    }
    default:
      throw Error('Unknown action.');
  }
  if (b.panel !== 'times') b.slots = [];
  b.revision++;
  session.last = fingerprint;
}
