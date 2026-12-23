'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import type { RTMClient } from 'agora-rtm';
import {
  ArrowLeft,
  ArrowRight,
  ArrowUpRight,
  AudioLines,
  Bath,
  BedDouble,
  BookmarkPlus,
  CalendarCheck,
  CalendarDays,
  Check,
  CircleDollarSign,
  Clock3,
  Columns2,
  Ellipsis,
  Heart,
  History,
  House,
  MapPin,
  Maximize,
  Search,
  SearchX,
  SlidersHorizontal,
} from 'lucide-react';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from './ui/dropdown-menu';
import { dollars, publisher, type Board, type Filters, type Home } from '@/lib/homes';
import { markets, stateFor, zoneFor } from '@/lib/markets';
import type { InspectionMessage } from '@/lib/inspection';
import { viewingSignal } from '@/lib/viewing-confirmation';
import './homes.css';

const storage = 'riley.search.v2';
type Draft = Partial<Record<keyof Filters, string>>;
type Failure = {
  message: string;
  retry?: 'search' | 'read' | 'finish' | 'start';
  data?: Record<string, unknown>;
  retryAfterMs?: number;
};
async function request(body: Record<string, unknown>) {
  const response = await fetch('/api/homes', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Home-Demo': 'browser' },
    body: JSON.stringify(body),
  });
  return { ...(await response.json()), expired: response.status === 401 };
}
export function useHomes(
  rtm: RTMClient | null,
  channel: string | undefined,
  messages: InspectionMessage[]
) {
  const [board, setBoard] = useState<Board>();
  const [follow, setFollow] = useState(false);
  const [available, setAvailable] = useState(false);
  const [tools, setTools] = useState(false);
  const [notice, setNotice] = useState('');
  const [failure, setFailure] = useState<Failure>();
  const [draft, setDraft] = useState<Draft>({});
  const [expires, setExpires] = useState(0);
  const [pendingAction, setPendingAction] = useState('');
  const key = useRef('');
  const saved = useRef('');
  const queue = useRef(Promise.resolve());
  const send = useCallback((action: string, data: Record<string, unknown> = {}) => {
    // Focusing an iframe fires between pointerdown and click. A background
    // refresh must not disable the pressed button or replace a pending write.
    if (action !== 'read') setPendingAction(action);
    const task = queue.current
      .then(async () => {
        const fail = (message: string, retryAfterMs?: number) => {
          if (action === 'search' || action === 'start' || action === 'finish') {
            setFailure({ message, retry: action, data, retryAfterMs });
          } else {
            // Reconcile an uncertain write before offering another confirmation.
            setFailure({ message, retry: 'read' });
          }
        };
        try {
          if (action !== 'read') setNotice('');
          if (action === 'close') {
            saved.current = '';
            setAvailable(false);
            try {
              localStorage.removeItem(storage);
            } catch {}
          }
          if (action === 'start' || action === 'close') {
            const result = await request({
              action: 'start',
              saved: data.resume ? saved.current : undefined,
            });
            if (result.error) {
              setFailure({ message: result.error });
              return;
            }
            if (key.current) void request({ action: 'close', key: key.current }).catch(() => {});
            key.current = result.key;
            setTools(result.tools);
            setExpires(result.expires);
            setDraft({});
            setBoard(result.board);
            setFollow(result.follow);
            setFailure(undefined);
            return;
          }
          if (!key.current) return;
          const result = await request({ key: key.current, action, ...data });
          if (result.board) setBoard(result.board);
          if (result.expired) {
            setFailure({
              message:
                'Session expired. Choose Follow-up to reopen a saved search or Reset to start again.',
            });
            return;
          }
          if (result.error) {
            if (action === 'search' && result.board && result.board.revision !== data.revision)
              setFailure({ message: result.error });
            else fail(result.error, result.retryAfterMs);
            return;
          }
          if (action === 'search') setDraft({});
          setFailure((previous) => {
            if (action !== 'read' || previous?.retry === 'read') return;
            if (previous?.retry === 'search' && previous.data?.revision !== result.board.revision)
              return;
            return previous;
          });
          if (result.saved) {
            saved.current = result.saved;
            setAvailable(true);
            try {
              localStorage.setItem(storage, result.saved);
              setNotice('Saved on this device.');
            } catch {
              setFailure({
                message: 'Storage unavailable. Follow-up works until this page closes.',
              });
            }
          }
        } catch {
          fail('Cannot reach the home search service. Please retry.');
        }
      })
      .finally(() => {
        if (queue.current === task) setPendingAction('');
      });
    queue.current = task;
    return task;
  }, []);
  const lastTurn = useRef('');
  const lastReply = useRef('');
  const turns = useRef(Promise.resolve());
  const message = messages.at(-1)?.streaming ? messages.at(-2) : messages.at(-1);
  useEffect(() => {
    if (!channel || !message || !board) return;
    // A completed reply also reconciles a missed board notification.
    if (message.role === 'agent' && lastReply.current !== channel + message.id) {
      lastReply.current = channel + message.id;
      if (!board.pendingViewing) void send('read');
    }
  }, [board, channel, message, send]);

  const signal = board && message && viewingSignal(board, message);
  const revision = board?.revision;
  const messageId = message?.id;
  const role = message?.role;
  useEffect(() => {
    if (!channel || !signal || !messageId || revision === undefined) return;
    const turn = [channel, revision, role, messageId, signal].join('/');
    if (turn === lastTurn.current) return;
    const body = {
      action: 'viewingTurn',
      key: key.current,
      channel,
      revision,
      replyId: role === 'user' ? messageId : undefined,
      signal,
    };
    const report = async () => {
      if (key.current !== body.key) return;
      try {
        const result = await request(body);
        // The confirmation may have completed even if its RTM notice was lost.
        if (!result.ok && key.current === body.key) await send('read');
      } catch {
        setFailure({ message: 'Voice confirmation unavailable. Review your choice on the page.' });
      }
    };
    const enqueue = () => {
      lastTurn.current = turn;
      turns.current = turns.current.then(report);
    };
    // The toolkit can revise a final "Yes" into a longer answer. Revoke immediately.
    if (signal !== 'accepted') return enqueue();
    const timer = setTimeout(enqueue, 650);
    return () => clearTimeout(timer);
  }, [channel, revision, role, messageId, signal, send]);
  useEffect(() => {
    try {
      saved.current = localStorage.getItem(storage) ?? '';
    } catch {}
    setAvailable(Boolean(saved.current));
    void send('start', { resume: Boolean(saved.current) });
    const refresh = () => void send('read');
    window.addEventListener('focus', refresh);
    return () => window.removeEventListener('focus', refresh);
  }, [send]);
  useEffect(() => {
    if (!rtm || !channel) return;
    const receive = (m: {
      publisher: string;
      channelName: string;
      message: string | Uint8Array;
    }) => {
      if (m.publisher !== publisher || m.channelName !== channel) return;
      try {
        const event = JSON.parse(
          typeof m.message === 'string' ? m.message : new TextDecoder().decode(m.message)
        );
        if (event.type === 'homes.changed') void send('read');
      } catch {}
    };
    rtm.addEventListener('message', receive);
    return () => rtm.removeEventListener('message', receive);
  }, [rtm, channel, send]);
  const finish = useCallback(() => send('finish'), [send]);
  return {
    board,
    key,
    follow,
    available,
    failure,
    busy: Boolean(pendingAction),
    searching: pendingAction === 'search',
    tools,
    send,
    finish,
    notice,
    draft,
    setDraft,
    expires,
  };
}
type Model = ReturnType<typeof useHomes>;
function HomeError({ model }: { model: Model }) {
  const { failure, send, busy } = model;
  const [ready, setReady] = useState<Failure>();
  useEffect(() => {
    if (!failure?.retryAfterMs) return;
    const timer = window.setTimeout(() => setReady(failure), failure.retryAfterMs);
    return () => window.clearTimeout(timer);
  }, [failure]);
  if (!failure) return null;
  const { message, retry, data, retryAfterMs } = failure;
  return (
    <p role="alert">
      {message}{' '}
      {retry && (
        <button
          disabled={busy || (!!retryAfterMs && ready !== failure)}
          onClick={() => void send(retry, data)}
        >
          Retry
        </button>
      )}
    </p>
  );
}
function HomePhoto({ home }: { home: Home }) {
  const photo = home.photo;
  return (
    <span className="hm-photo">
      <span
        className="hm-photo-image"
        style={
          typeof photo === 'number'
            ? photo >= 6
              ? {
                  backgroundImage: 'url(/markets.png)',
                  backgroundSize: '300% 400%',
                  backgroundPosition:
                    ((photo - 6) % 3) * 50 + '% ' + (Math.floor((photo - 6) / 3) * 100) / 3 + '%',
                }
              : {
                  backgroundImage: 'url(/homes.png)',
                  backgroundSize: '200% 300%',
                  backgroundPosition: (photo % 2) * 100 + '% ' + Math.floor(photo / 2) * 50 + '%',
                }
            : { backgroundImage: 'url(' + JSON.stringify(photo) + ')' }
        }
      />
    </span>
  );
}

type Action = (action: string, data?: Record<string, unknown>) => void;
type BoardProps = { board: Board; act: Action; busy: boolean };

function priceLabel(filters: Filters) {
  return filters.maxPrice ? dollars(filters.maxPrice) + ' max' : 'Any price';
}
function bedLabel(filters: Filters) {
  return filters.beds ? filters.beds + '+ beds' : 'Any beds';
}

function SearchForm({ model, filters }: { model: Model; filters: Filters }) {
  const [expanded, setExpanded] = useState(false);
  const { draft, setDraft, busy, searching, send } = model;
  const inputs = { ...filters, maxPrice: filters.maxPrice || '', ...draft };
  const hasEdits =
    inputs.area !== filters.area ||
    Number(inputs.maxPrice) !== filters.maxPrice ||
    Number(inputs.beds) !== filters.beds;
  async function search() {
    await send('search', { ...inputs, revision: model.board?.revision });
    setExpanded(false);
  }
  return (
    <>
      <button
        className="hm-mobile-filter"
        aria-expanded={expanded}
        aria-controls="home-filters"
        onClick={() => setExpanded(!expanded)}
      >
        <MapPin />
        <span>
          <strong>{filters.area}</strong>
          <small>
            {priceLabel(filters)} · {bedLabel(filters)}
          </small>
        </span>
        <span>
          <SlidersHorizontal />
          {expanded ? 'Close' : 'Filters'}
        </span>
      </button>
      <form
        className="hm-form"
        id="home-filters"
        data-expanded={expanded}
        onSubmit={(event) => {
          event.preventDefault();
          void search();
        }}
      >
        <label>
          <MapPin />
          <span>
            City or region
            <input
              type="search"
              list="hm-areas"
              autoComplete="off"
              name="area"
              disabled={searching}
              value={inputs.area}
              onChange={(e) => setDraft({ ...draft, area: e.target.value })}
              maxLength={180}
              onFocus={(e) => e.target.select()}
              placeholder="SF, San Jose…"
            />
            <datalist id="hm-areas">
              {markets.map((area) => (
                <option key={area} value={area} />
              ))}
            </datalist>
          </span>
        </label>
        <label>
          <CircleDollarSign />
          <span>
            Max price
            <input
              name="maxPrice"
              inputMode="numeric"
              disabled={searching}
              placeholder="Any price"
              value={draft.maxPrice ?? (filters.maxPrice ? dollars(filters.maxPrice) : '')}
              onFocus={(event) => event.currentTarget.select()}
              onChange={(e) => {
                const value = e.target.value.replace(/[$,\s]/g, '');
                if (/^\d{0,9}$/.test(value)) setDraft({ ...draft, maxPrice: value });
              }}
            />
          </span>
        </label>
        <label>
          <BedDouble />
          <span>
            Bedrooms
            <select
              name="beds"
              disabled={searching}
              value={inputs.beds}
              onChange={(e) => setDraft({ ...draft, beds: e.target.value })}
            >
              {Array.from({ length: 11 }, (_, n) => (
                <option value={n} key={n}>
                  {n ? n + '+ beds' : 'Any beds'}
                </option>
              ))}
            </select>
          </span>
        </label>
        <button className="hm-btn primary" disabled={busy}>
          <Search />
          {searching ? 'Searching…' : 'Search'}
        </button>
      </form>
      {hasEdits && (
        <p className="hm-note">
          Search to apply your edits.{' '}
          <button onClick={() => setDraft({})}>Use current filters</button>
        </p>
      )}
    </>
  );
}

function Stats({ home }: { home: Home }) {
  return (
    <div className="hm-stats">
      <span>
        <BedDouble />
        {home.beds} {home.beds === 1 ? 'bed' : 'beds'}
      </span>
      <span>
        <Bath />
        {home.baths} {home.baths === 1 ? 'bath' : 'baths'}
      </span>
      {home.sqft != null && (
        <span>
          <Maximize />
          {home.sqft.toLocaleString('en-US')} sq ft
        </span>
      )}
    </div>
  );
}

function ListingPhoto({
  home,
  board,
  act,
  busy,
  discussed,
}: { home: Home; discussed?: string } & BoardProps) {
  const liked = board.saved.some((item) => item.id === home.id);
  return (
    <div className="hm-cover">
      <button
        className="hm-open"
        aria-label={'View details for ' + home.address}
        disabled={busy}
        onClick={() => act('detail', { id: home.id })}
      >
        <HomePhoto home={home} />
      </button>
      <button
        className="hm-heart"
        disabled={busy}
        aria-pressed={liked}
        aria-label={(liked ? 'Remove ' : 'Save ') + home.address}
        onClick={() => act(liked ? 'remove' : 'save', { id: home.id })}
      >
        <Heart fill={liked ? 'currentColor' : 'none'} />
      </button>
      {discussed === home.id && (
        <span className="hm-speaking">
          <AudioLines />
          Now discussing
        </span>
      )}
    </div>
  );
}

function Comparison({ board, act, busy, discussed }: BoardProps & { discussed?: string }) {
  const { focus, filters } = board;
  const [first] = focus;
  function difference(delta: number, unit: 'price' | 'size') {
    if (!delta || focus.length !== 2) return null;
    const amount = Math.abs(delta);
    const label = unit === 'price' ? dollars(amount) : amount.toLocaleString('en-US') + ' sq ft';
    return (
      <small>
        {label} {delta > 0 ? 'more' : 'less'}
      </small>
    );
  }
  return (
    <div className="hm-compare" tabIndex={0} aria-label="Comparison table">
      <table>
        <thead>
          <tr>
            <th scope="col">
              Your search<span>{filters.area}</span>
              <span>{priceLabel(filters)}</span>
              <span>{bedLabel(filters)}</span>
            </th>
            {focus.map((home) => (
              <th key={home.id} scope="col">
                <ListingPhoto {...{ home, board, act, busy, discussed }} />
                <strong className={discussed === home.id ? 'hm-accent' : ''}>{home.address}</strong>
                <span>
                  {home.area}, {stateFor(home.area)}
                </span>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          <tr>
            <th scope="row">
              <CircleDollarSign />
              Price
            </th>
            {focus.map((h) => (
              <td key={h.id}>
                <strong>{dollars(h.price)}</strong>
                {difference(h.price - first.price, 'price')}
              </td>
            ))}
          </tr>
          <tr>
            <th scope="row">
              <Maximize />
              Floor area
            </th>
            {focus.map((h) => (
              <td key={h.id}>
                {h.sqft == null ? 'Unavailable' : h.sqft.toLocaleString('en-US') + ' sq ft'}
                {h.sqft != null && first.sqft != null && difference(h.sqft - first.sqft, 'size')}
              </td>
            ))}
          </tr>
          <tr className="hm-separate">
            <th scope="row">
              <BedDouble />
              Bedrooms
            </th>
            {focus.map((h) => (
              <td key={h.id}>{h.beds}</td>
            ))}
          </tr>
          <tr className="hm-separate">
            <th scope="row">
              <Bath />
              Bathrooms
            </th>
            {focus.map((h) => (
              <td key={h.id}>{h.baths}</td>
            ))}
          </tr>
          <tr className="hm-combined">
            <th scope="row">Beds and baths</th>
            {focus.map((h) => (
              <td key={h.id}>
                {h.beds} bd · {h.baths} ba
              </td>
            ))}
          </tr>
          <tr>
            <th scope="row">
              <House />
              Highlights
            </th>
            {focus.map((h) => (
              <td key={h.id}>{h.feature}</td>
            ))}
          </tr>
        </tbody>
        <tfoot>
          <tr>
            <td />
            {focus.map((h) => (
              <td key={h.id}>
                <button
                  className="hm-btn secondary"
                  disabled={busy}
                  onClick={() => act('times', { id: h.id })}
                >
                  <CalendarDays />
                  Tour times
                </button>
              </td>
            ))}
          </tr>
        </tfoot>
      </table>
    </div>
  );
}

function ConfirmTour({ board, act, busy, voice }: BoardProps & { voice: boolean }) {
  const pending = board.pendingViewing;
  if (!pending) return null;
  const previous = board.visits.find((v) => v.id === pending.receipt);
  const home = pending.action === 'cancel' ? previous?.home : board.focus[0];
  if (!home) return null;
  const label = { book: 'Confirm tour', change: 'Confirm change', cancel: 'Confirm cancellation' }[
    pending.action
  ];
  return (
    <section className="hm-confirm" aria-label="Review tour">
      <div role="status">
        <CalendarCheck />
        <div>
          <h3>
            {
              {
                book: 'Review your tour',
                change: 'Review time change',
                cancel: 'Cancel this tour?',
              }[pending.action]
            }
          </h3>
          {pending.action === 'change' && previous && <p>From {previous.slot.label}</p>}
          <strong>
            {home.address}, {home.area} · {pending.slot.label}
          </strong>
          {voice && <p>After Riley reads back the details, say “Yes” or select {label}.</p>}
        </div>
      </div>
      <footer>
        <small>Simulated tour · No one will be contacted.</small>
        <div>
          <button className="hm-btn" disabled={busy} onClick={() => act('clearSelection')}>
            Go back
          </button>
          <button
            className="hm-btn primary"
            disabled={busy}
            onClick={() =>
              act(pending.action, {
                id: pending.id,
                slot: pending.slot.id,
                receipt: pending.receipt,
                confirmed: true,
              })
            }
          >
            {label}
            <ArrowRight />
          </button>
        </div>
      </footer>
    </section>
  );
}

function TourBoard({ voice, ...props }: BoardProps & { voice: boolean }) {
  const { board, act, busy } = props;
  const { visits, pendingViewing, slots, focus } = board;
  const [home] = focus;
  const confirmation = <ConfirmTour {...props} voice={voice} />;
  if (board.panel === 'receipt')
    return (
      <>
        {!visits.length && <p>No tours scheduled. Open a home and choose a time.</p>}
        {visits.map((v) => {
          const [day, time] = v.slot.label.split(' · ');
          return (
            <div key={v.id}>
              <article className="hm-receipt hm-panel">
                <ListingPhoto {...props} home={v.home} />
                <div className="hm-receipt-info">
                  <span className="hm-confirmed">
                    <Check />
                    Tour confirmed
                  </span>
                  <h3>{v.home.address}</h3>
                  <p>
                    {v.home.area}, {stateFor(v.home.area)}
                  </p>
                  <strong>
                    <CalendarDays />
                    {day}
                  </strong>
                  <strong>
                    <Clock3 />
                    {time}
                  </strong>
                  <small>Simulated tour · No one will be contacted.</small>
                  <div>
                    <button
                      disabled={busy}
                      className="hm-btn primary"
                      onClick={() => act('times', { id: v.home.id })}
                    >
                      <CalendarDays />
                      Change time
                    </button>
                    <button
                      disabled={busy}
                      className="hm-btn"
                      onClick={() => act('requestCancel', { receipt: v.id })}
                    >
                      Cancel tour
                    </button>
                  </div>
                </div>
              </article>
              {pendingViewing?.receipt === v.id && confirmation}
            </div>
          );
        })}
      </>
    );
  if (!home) return null;
  const days = new Map<string, typeof slots>();
  for (const slot of slots) {
    const day = slot.label.split(' · ')[0];
    days.set(day, [...(days.get(day) ?? []), slot]);
  }
  return (
    <>
      <article className="hm-schedule hm-panel">
        <div className="hm-property">
          <div className="hm-cover">
            <HomePhoto home={home} />
          </div>
          <div>
            <h3>{home.address}</h3>
            <p>
              {home.area}, {stateFor(home.area)}
            </p>
            <strong>{dollars(home.price)}</strong>
            <Stats home={home} />
          </div>
        </div>
        <div className="hm-slots">
          <div>
            <h3>Choose a time</h3>
            <small>
              <Clock3 />
              30 min ·{' '}
              {zoneFor(home.area) === 'America/New_York'
                ? 'Eastern time (ET)'
                : 'Pacific time (PT)'}
            </small>
          </div>
          {!slots.length && <p>No shared openings. Try another home or reset.</p>}
          {[...days].map(([day, times]) => (
            <section key={day}>
              <h4>{day}</h4>
              <div>
                {times.map((slot) => {
                  const selected = pendingViewing?.slot.id === slot.id;
                  return (
                    <button
                      className="hm-btn"
                      key={slot.id}
                      aria-label={slot.label}
                      disabled={busy}
                      aria-pressed={selected}
                      onClick={() => act('selectTime', { id: home.id, slot: slot.id })}
                    >
                      {selected && <Check />}
                      {slot.label.split(' · ')[1].split(' to ')[0]}
                    </button>
                  );
                })}
              </div>
            </section>
          ))}
        </div>
      </article>
      {confirmation}
    </>
  );
}

function SearchResults({ board, act, busy, discussed }: BoardProps & { discussed?: string }) {
  const { filters, panel } = board;
  const list = panel === 'saved' ? board.saved : panel === 'detail' ? board.focus : board.results;
  const first = list.find((h) => h.id === board.comparisonStart);
  if (!list.length) {
    if (panel === 'saved') return <p>Use the heart on any home to add it here.</p>;
    if (!board.searched) return <p>Choose a city or region and search to see sample homes.</p>;
    return (
      <section className="hm-zero hm-panel">
        <SearchX />
        <h3 role="status">No matches in {filters.area}</h3>
        <p>Try changing one filter in this sample search.</p>
        <div className="hm-adjust">
          {board.suggestions?.map((f, i) => (
            <button
              className="hm-btn primary"
              key={i}
              disabled={busy}
              onClick={() => act('search', f)}
            >
              {f.area !== filters.area
                ? 'Include ' + f.area
                : f.beds !== filters.beds
                ? 'Try ' + f.beds + '+ beds'
                : 'Raise maximum to ' + dollars(f.maxPrice)}
            </button>
          ))}
          <button
            className="hm-btn"
            disabled={busy}
            onClick={() => act('search', { area: filters.area, beds: 0, maxPrice: 0 })}
          >
            Clear price and beds
          </button>
        </div>
      </section>
    );
  }
  return (
    <>
      {first && (
        <p className="hm-note" role="status">
          Select another home to compare with {first.address}.{' '}
          <button disabled={busy} onClick={() => act('clearSelection')}>
            Cancel
          </button>
        </p>
      )}
      <div className="hm-grid" data-detail={panel === 'detail'}>
        {list.map((h) => (
          <article
            key={h.id}
            className="hm-listing hm-panel"
            data-active={discussed === h.id || first?.id === h.id}
          >
            <ListingPhoto {...{ board, act, busy, home: h, discussed }} />
            <div className="hm-info">
              <button
                disabled={busy}
                className="hm-address"
                onClick={() => act('detail', { id: h.id })}
              >
                <strong>{dollars(h.price)}</strong>
                {h.address}, {h.area}, {stateFor(h.area)}
              </button>
              <Stats home={h} />
              {panel === 'detail' && <p>{h.feature}</p>}
              <div className="hm-actions">
                {list.length > 2 || first ? (
                  <button
                    disabled={busy}
                    aria-pressed={first?.id === h.id}
                    onClick={() =>
                      first && first.id !== h.id
                        ? act('compare', { ids: first.id + ',' + h.id })
                        : act(first ? 'clearSelection' : 'startCompare', { id: h.id })
                    }
                  >
                    <Columns2 />
                    {first?.id === h.id ? 'Cancel' : 'Compare'}
                  </button>
                ) : (
                  panel !== 'detail' && (
                    <button disabled={busy} onClick={() => act('detail', { id: h.id })}>
                      View details
                      <ArrowUpRight />
                    </button>
                  )
                )}
                <button
                  className={'hm-btn ' + (discussed === h.id ? 'primary' : 'secondary')}
                  disabled={busy}
                  onClick={() => act('times', { id: h.id })}
                >
                  <CalendarDays />
                  Tour times
                </button>
              </div>
            </div>
          </article>
        ))}
      </div>
    </>
  );
}

export function HomeBoard({
  model,
  locked,
  onSwitch,
  discussed,
}: {
  model: Model;
  locked: boolean;
  onSwitch: () => void;
  discussed?: string;
}) {
  const { board, follow, available, busy, send, finish, notice } = model;
  const container = useRef<HTMLElement>(null);
  const panel = board?.panel;
  useEffect(() => {
    if (panel && container.current && container.current.getBoundingClientRect().top < 0)
      window.scrollTo(0, 0);
  }, [panel]);
  function switchSearch(mode: 'new' | 'follow' | 'reset') {
    onSwitch();
    void send(mode === 'reset' ? 'close' : 'start', { resume: mode === 'follow' });
  }
  if (!board || !panel)
    return (
      <div>
        {model.failure ? (
          <>
            <HomeError model={model} />
            <button className="hm-btn" disabled={busy} onClick={() => switchSearch('reset')}>
              Reset
            </button>
          </>
        ) : (
          <p role="status">Opening sample homes…</p>
        )}
      </div>
    );
  const { filters, revision, saved, visits } = board;
  const act: Action = (action, data = {}) => {
    void send(action, { ...data, revision });
  };
  const props = { board, act, busy };
  const title = {
    results: board.searched && board.results.length ? 'Homes in ' + filters.area : 'Homes for sale',
    saved: 'Your shortlist',
    compare: 'Compare homes',
    detail: 'Property details',
    times: 'Schedule a tour',
    receipt: 'Your tours',
  }[panel];
  const list = panel === 'saved' ? saved : board.results;
  const canSave = !locked && (board.dirty || !available || !follow);
  const save = (
    <button disabled={busy} onClick={() => void finish()}>
      <BookmarkPlus />
      Save for follow-up
    </button>
  );
  const resume = (
    <button disabled={busy || locked} onClick={() => switchSearch('follow')}>
      Follow-up <ArrowRight />
    </button>
  );
  return (
    <section className="hm" ref={container} aria-label="Home search">
      <div className="hm-title">
        {panel !== 'results' && (
          <button
            className="hm-back"
            disabled={busy}
            aria-label="Back to results"
            onClick={() => act('results')}
          >
            <ArrowLeft />
          </button>
        )}
        <h2 aria-live="polite">{title}</h2>
        <nav aria-label="Views">
          <button
            aria-label={'Saved homes, ' + saved.length}
            aria-pressed={panel === 'saved'}
            disabled={busy}
            onClick={() => act('saved')}
          >
            <Heart />
            <span>Saved</span>
            {saved.length > 0 && <b>{saved.length}</b>}
          </button>
          <button
            aria-label={'Tours, ' + visits.length}
            aria-pressed={panel === 'receipt'}
            disabled={busy}
            onClick={() => act('receipt')}
          >
            <CalendarDays />
            <span>Tours</span>
            {visits.length > 0 && <b>{visits.length}</b>}
          </button>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button aria-label="More search options">
                <Ellipsis />
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem disabled={locked || busy} onSelect={() => switchSearch('new')}>
                Find homes
              </DropdownMenuItem>
              <DropdownMenuItem disabled={locked || busy} onSelect={() => void finish()}>
                Save for follow-up
              </DropdownMenuItem>
              <DropdownMenuItem
                disabled={locked || busy || !available}
                onSelect={() => switchSearch('follow')}
              >
                Follow-up
              </DropdownMenuItem>
              <DropdownMenuItem disabled={locked || busy} onSelect={() => switchSearch('reset')}>
                Reset
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </nav>
      </div>
      <HomeError model={model} />
      {notice && (
        <div role="status" className="hm-note">
          {notice} {!locked && resume}
        </div>
      )}
      {panel === 'results' && <SearchForm model={model} filters={filters} />}
      {(panel === 'results' || panel === 'saved') && (
        <div className="hm-meta">
          <strong>
            {list.length} {list.length === 1 ? 'home' : 'homes'}
          </strong>
          <span>{board.source === 'Fictional homes' ? 'Sample listings' : board.source}</span>
          {list.length === 2 && (
            <button
              disabled={busy}
              onClick={() => act('compare', { ids: list.map((h) => h.id).join(',') })}
            >
              <Columns2 />
              Compare both
            </button>
          )}
          {canSave && !notice && save}
        </div>
      )}
      {panel === 'compare' ? (
        <Comparison {...props} discussed={discussed} />
      ) : panel === 'receipt' || panel === 'times' ? (
        <TourBoard {...props} voice={locked && model.tools} />
      ) : (
        <SearchResults {...props} discussed={discussed} />
      )}
      {panel !== 'results' && panel !== 'saved' && canSave && !notice && (
        <div className="hm-save">{save}</div>
      )}
      {follow && panel !== 'times' && panel !== 'compare' && (
        <section className="hm-saved">
          {panel !== 'results' && (
            <>
              <h3>
                Last search{' '}
                <button disabled={busy} onClick={() => act('results')}>
                  View results <ArrowRight />
                </button>
              </h3>
              <div>
                <span>
                  <MapPin />
                  {filters.area}
                </span>
                <span>
                  <CircleDollarSign />
                  {priceLabel(filters)}
                </span>
                <span>
                  <BedDouble />
                  {bedLabel(filters)}
                </span>
              </div>
            </>
          )}
          <footer>
            <History />
            Saved on this device for up to 7 days.
            <button disabled={locked || busy} onClick={() => switchSearch('reset')}>
              Reset
            </button>
          </footer>
        </section>
      )}
    </section>
  );
}
