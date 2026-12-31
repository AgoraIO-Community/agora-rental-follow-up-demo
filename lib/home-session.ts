import { citiesFor, parseArea, zoneFor } from './markets';
import { randomInt, randomUUID, createHmac, timingSafeEqual } from 'node:crypto';
import type { Board, Home } from './homes';
import { dollars, initialFilters } from './homes';
import { homes, openings } from './scenario-knowledge';
import { searchRepliers } from './repliers';
import type { ViewingSignal } from './viewing-confirmation';

type Search = {
  board: Board;
  seed: number;
  base: number;
  calendarBases?: Partial<Record<ReturnType<typeof zoneFor>, number>>;
  expires: number;
  follow: boolean;
};
export type Session = Search & {
  activeUntil?: number;
  voiceUntil?: number;
  voice?: string;
  consent?: { revision: number; accepted: boolean; until: number; replyId?: string; notify?: () => void };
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

export function snapshot({ board, seed, base, calendarBases, expires }: Session) {
  const savedBoard = {
    ...board,
    dirty: false,
    comparisonStart: undefined,
    pendingViewing: undefined,
    slots: [],
  };
  const data = JSON.stringify({ board: savedBoard, seed, base, calendarBases, expires });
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
  const active = createSession(saved);
  sessions.set(active.key, active.session);
  return active;
}
export function createSession(saved?: string) {
  const now = Date.now();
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
  }
  const key = randomUUID();
  touch(session);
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
function touch(session: Session) {
  session.activeUntil = Math.min(session.expires, Date.now() + 3600000);
}
export function finish(session: Session) {
  touch(session);
  session.consent = undefined;
  session.voice = undefined;
  session.channel = undefined;
  session.board.dirty = false;
  return snapshot(session);
}
export function bind(session: Session, channel: string) {
  touch(session);
  session.consent = undefined;
  session.channel = channel;
  session.voiceUntil = Date.now() + 600000;
  session.voice = randomUUID();
  return session.voice;
}
export function recordViewingTurn(
  session: Session,
  channel: string,
  revision: number,
  signal: ViewingSignal,
  replyId?: string,
) {
  if (
    !session.voice ||
    session.channel !== channel ||
    !session.board.pendingViewing ||
    session.board.revision !== revision ||
    (replyId !== undefined && (typeof replyId !== 'string' || !replyId || replyId.length > 128)) ||
    (session.voiceUntil ?? 0) <= Date.now()
  )
    return false;
  const last = session.consent;
  last?.notify?.();
  session.consent = undefined;
  if (signal === 'recap') {
    session.consent = { revision, accepted: false, until: Date.now() + 60000 };
  } else if (
    last?.revision === revision &&
    (last.replyId === undefined || last.replyId === replyId) &&
    last.until > Date.now()
  ) {
    // A transcript can be revised within one reply. A correction revokes the
    // grant immediately. Only the same reply may complete that recap again.
    if (signal === 'clear' && replyId) {
      session.consent = { revision, accepted: false, until: last.until, replyId };
    } else if (signal === 'accepted' && (!last.accepted || replyId)) {
      const until = Math.min(last.until, Date.now() + 15000);
      session.consent = { revision, accepted: true, until, replyId };
    }
  }
  return true;
}
// Voice suggestions are separate from cards, slot IDs and the consent recap.
function spokenSelection(b: Board) {
  const [first, second] = b.focus;
  if (!first || b.pendingViewing) return;
  if (b.panel === 'times') {
    const offers = b.slots.slice(0, 2).map((slot) => slot.label.replace(' · ', ' from '));
    if (!offers.length) return 'There are no openings on the current calendar.';
    if (offers.length === 1) return `Does ${offers[0]} work for you?`;
    return `Would you prefer ${offers.join(' or ')}?`;
  }
  if (b.panel === 'detail')
    return `${first.address} in ${first.area} is listed for ${dollars(first.price)}.`;
  if (b.panel === 'compare' && second)
    return `${first.address} is listed for ${dollars(first.price)} and ${second.address} for ${dollars(second.price)}.`;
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
  const listings = b.panel === 'saved' ? b.saved : b.results;
  const selected = b.comparisonStart ? listings.filter((h) => h.id === b.comparisonStart) : b.focus;
  return {
    revision: b.revision,
    searched: b.searched,
    spokenSummary: spokenSelection(b),
    filters: b.filters,
    panel: b.panel,
    suggestions: b.suggestions,
    results: b.results.map(compact),
    selected: selected.map(compact),
    comparisonStart: b.comparisonStart,
    pendingViewing: b.pendingViewing,
    prepared: Boolean(b.pendingViewing),
    saved: b.saved.map(compact),
    visits: b.visits.map((v) => ({ id: v.id, receipt: v.id, home: compact(v.home), slot: v.slot })),
    slots: b.slots,
    next:
      b.panel === 'times' && b.slots.length && !b.pendingViewing
        ? 'Offer two openings at most. When the user picks one, call ' +
          (b.visits.some((v) => v.home.id === b.focus[0]?.id) ? 'ChangeViewing' : 'BookViewing') +
          ' with the chosen slot id before reading it back. Wait for pendingViewing.'
        : undefined,
  };
}
export function searchSummary(b: Board) {
  const count = b.results.length;
  return {
    spokenSummary: count
      ? `I found ${count} matching ${count === 1 ? 'home' : 'homes'} starting at ${dollars(Math.min(...b.results.map((h) => h.price)))}.`
      : 'I found no matches with these filters.',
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
      ? 'Use spokenSummary. Leave the list on screen. Only discuss searched cities.'
      : 'Offer ONE suggested change and ask permission. Do not retry the same query.',
  };
}
export function callbackLine(b: Board) {
  if (b.visits.length)
    return (
      'You have a simulated tour for ' + b.visits[0].slot.label.replace(' · ', ' from ') + '. Would you like to review it?'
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
function viewingSlots(session: Session, home: Home) {
  const zone = zoneFor(home.area);
  const now = Date.now();
  // Older signed snapshots have a single base shared by both coasts.
  const base = session.calendarBases?.[zone] ?? session.base;
  let slots = openings(session.seed, new Date(base), zone);
  if (slots.every((slot) => Date.parse(slot.startsAt) <= now)) {
    session.calendarBases = { ...session.calendarBases, [zone]: now };
    slots = openings(session.seed, new Date(now), zone);
  }
  return slots.filter(
    (slot) =>
      Date.parse(slot.startsAt) > now && !session.board.visits.some((v) => v.slot.id === slot.id),
  );
}

export async function run(
  session: Session,
  input: Command,
  source: 'browser' | 'voice' = 'browser',
  waitForReply?: () => Promise<void>,
) {
  const b = session.board;
  if (source === 'voice' && input.action === 'confirmViewing') {
    const draft = b.pendingViewing;
    if (!draft) throw Error('No pending tour. Read the board and prepare the requested action.');
    input = {
      action: draft.action,
      id: draft.id,
      receipt: draft.receipt,
      slot: draft.slot.id,
      revision: b.revision,
      confirmed: true,
    };
  }
  const { action, revision } = input;
  const id =
    action === 'change' && source === 'voice'
      ? b.visits.find((visit) => visit.id === input.receipt)?.home.id
      : input.id;
  if (action === 'read') {
    touch(session);
    return;
  }
  const fingerprint = JSON.stringify(input);
  // The tool callback and the browser's final transcript travel independently.
  const recap = session.consent;
  if (
    source === 'voice' &&
    (input.confirmed === true || input.confirmed === 'true') &&
    (action === 'book' || action === 'change' || action === 'cancel') &&
    recap &&
    !recap.accepted &&
    recap.until > Date.now() &&
    String(revision) === String(recap.revision) &&
    !recap.notify
  ) {
    const voice = session.voice;
    if (waitForReply) await waitForReply();
    else {
      await new Promise<void>((resolve) => {
        const timeout = setTimeout(resolve, 1800);
        recap.notify = () => {
          clearTimeout(timeout);
          resolve();
        };
      });
    }
    if (!voice || session.voice !== voice || (session.voiceUntil ?? 0) <= Date.now())
      throw Error('Voice session expired.');
  }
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
  const selectedSlot = () => {
    const slot = b.slots.find((t) => t.id === input.slot);
    if (
      b.panel !== 'times' ||
      id !== b.focus[0]?.id ||
      !slot ||
      Date.parse(slot.startsAt) <= Date.now() ||
      b.visits.some((v) => v.slot.id === slot.id)
    )
      throw Error('Check available times again.');
    return slot;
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
      const voice = session.voice;
      const results =
        b.source === 'Repliers sample'
          ? await searchRepliers(filters)
          : homes.filter(
              (h) =>
                market.includes(h.area) && h.beds >= beds && (!maxPrice || h.price <= maxPrice),
            );
      if (String(revision) !== String(b.revision) || voice !== session.voice)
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
    case 'startCompare': {
      const list = b.panel === 'saved' ? b.saved : b.panel === 'results' ? b.results : [];
      const first = list.find((h) => h.id === id);
      if (!first || list.length < 2) throw Error('Choose a home from the current list.');
      b.comparisonStart = first.id;
      break;
    }
    case 'clearSelection':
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
      if (b.panel === 'saved' && (b.comparisonStart === id || b.saved.length < 2))
        b.comparisonStart = undefined;
      break;
    case 'saved':
    case 'results':
      b.focus = [];
      b.panel = action;
      break;
    case 'times': {
      const home = find(id);
      if (
        source === 'voice' &&
        b.panel === 'times' &&
        b.pendingViewing?.id === home.id &&
        Date.parse(b.pendingViewing.slot.startsAt) > Date.now()
      )
        return;
      b.focus = [home];
      b.slots = viewingSlots(session, home);
      b.panel = 'times';
      break;
    }
    case 'selectTime': {
      const home = find(id);
      const prior = b.visits.find((v) => v.home.id === id);
      b.pendingViewing = {
        action: prior ? 'change' : 'book',
        id: home.id,
        receipt: prior?.id,
        slot: selectedSlot(),
      };
      break;
    }
    case 'requestCancel': {
      const visit = b.visits.find((v) => v.id === input.receipt);
      if (b.panel !== 'receipt' || !visit) throw Error('Unknown viewing.');
      b.pendingViewing = {
        action: 'cancel',
        id: visit.home.id,
        receipt: visit.id,
        slot: visit.slot,
      };
      break;
    }
    case 'receipt':
      b.focus = [];
      b.panel = 'receipt';
      break;
    case 'book':
    case 'change':
    case 'cancel': {
      const consent = session.consent;
      const confirmed = input.confirmed === true || input.confirmed === 'true';
      const pending = b.pendingViewing;
      const matches =
        pending?.action === action &&
        (action === 'book' || pending.receipt === input.receipt) &&
        (action === 'cancel' || (pending.id === id && pending.slot.id === input.slot));
      if (
        source === 'voice' &&
        (!confirmed ||
          !pending ||
          !consent?.accepted ||
          consent.revision !== b.revision ||
          consent.until <= Date.now())
      ) {
        if (!pending || (!confirmed && !matches)) {
          if (action === 'cancel') {
            const visit = b.visits.find((v) => v.id === input.receipt);
            if (!visit) throw Error('Unknown viewing.');
            b.panel = 'receipt';
            b.focus = [];
            b.slots = [];
            b.pendingViewing = { action, id: visit.home.id, receipt: visit.id, slot: visit.slot };
          } else {
            const home = find(id);
            const visit = b.visits.find((v) => v.home.id === id);
            if (action === 'change' ? !visit || visit.id !== input.receipt : !!visit)
              throw Error('Review the existing viewing before changing it.');
            b.pendingViewing = { action, id: home.id, receipt: visit?.id, slot: selectedSlot() };
          }
          b.comparisonStart = undefined;
          b.revision++;
          session.last = undefined;
          session.consent = undefined;
        }
        return 'confirmation_required';
      }
      if (!confirmed) throw Error('Explicit confirmation required.');
      if (pending && !matches)
        throw Error(
          'The selected viewing changed. Review the current selection and confirm again.',
        );
      const prior = b.visits.find((v) => v.id === input.receipt);
      if (action !== 'book' && !prior) throw Error('Unknown viewing.');
      if (action === 'cancel') b.visits = b.visits.filter((v) => v !== prior);
      else {
        const home = find(id);
        const slot = selectedSlot();
        if (prior && action === 'change') {
          if (prior.home.id !== id) throw Error('Select the original home to change its time.');
          prior.slot = slot;
        } else {
          if (b.visits.some((v) => v.home.id === id))
            throw Error('Use change for an existing viewing.');
          b.visits.push({ id: 'V' + randomUUID().slice(0, 8), home, slot });
        }
      }
      b.focus = [];
      b.slots = [];
      b.panel = 'receipt';
      break;
    }
    default:
      throw Error('Unknown action.');
  }
  if (b.panel !== 'times') b.slots = [];
  if (action !== 'save' && action !== 'remove') {
    if (action !== 'startCompare') b.comparisonStart = undefined;
    if (action !== 'selectTime' && action !== 'requestCancel') b.pendingViewing = undefined;
  }
  if (['search', 'save', 'remove', 'book', 'change', 'cancel'].includes(action)) b.dirty = true;
  touch(session);
  session.consent = undefined;
  b.revision++;
  session.last = fingerprint;
}
