'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import type { RTMClient } from 'agora-rtm';
import { Heart, CalendarDays, ArrowRight } from 'lucide-react';
import { dollars, publisher, type Board, type Filters, type Home } from '@/lib/homes';
import { markets, zoneFor } from '@/lib/markets';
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
  messages: InspectionMessage[],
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
    setPendingAction(action);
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
              setNotice('Saved on this device. Choose Follow-up to resume.');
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
  useEffect(() => {
    const message = messages.at(-1)?.streaming ? messages.at(-2) : messages.at(-1);
    if (!channel || !message || !board) return;
    // A completed reply also reconciles a missed board notification.
    if (message.role === 'agent' && lastReply.current !== channel + message.id) {
      lastReply.current = channel + message.id;
      if (!board.pendingViewing) void send('read');
    }
    if (!board.pendingViewing) return;
    const signal = viewingSignal(board, message);
    if (!signal) return;
    // The toolkit can append sentences to a turn after its first final segment.
    const turn = [channel, message.role, message.id, signal].join('/');
    if (turn === lastTurn.current) return;
    lastTurn.current = turn;
    const body = {
      action: 'viewingTurn',
      key: key.current,
      channel,
      revision: board.revision,
      signal,
    };
    turns.current = turns.current.then(async () => {
      if (key.current !== body.key) return;
      try {
        const result = await request(body);
        // The confirmation may have completed even if its RTM notice was lost.
        if (!result.ok && key.current === body.key) await send('read');
      } catch {
        setFailure({ message: 'Voice confirmation unavailable. Review your choice on the page.' });
      }
    });
  }, [board, channel, messages, send]);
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
          typeof m.message === 'string' ? m.message : new TextDecoder().decode(m.message),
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
export function HomeModes({
  model,
  locked,
  onSwitch,
}: {
  model: Model;
  locked: boolean;
  onSwitch: () => void;
}) {
  const { board, follow, available, send, busy } = model;
  return (
    <div className="hm-modes">
      <button
        disabled={locked || busy || (!follow && !!board)}
        aria-pressed={!follow}
        onClick={() => {
          onSwitch();
          void send('start');
        }}
      >
        1 · Find homes
      </button>
      <button
        disabled={locked || busy || !available}
        aria-pressed={follow}
        onClick={() => {
          onSwitch();
          void send('start', { resume: true });
        }}
      >
        2 · Follow-up
      </button>
      <button
        disabled={locked || busy}
        onClick={() => {
          onSwitch();
          void send('close');
        }}
      >
        Reset
      </button>
    </div>
  );
}

function HomePhoto({ home }: { home: Home }) {
  const photo = home.photo;
  return (
    <span
      className="hm-photo"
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
  );
}

export function HomeBoard({ model, locked }: { model: Model; locked: boolean }) {
  const { board: b, send, busy, follow, finish, draft, setDraft } = model;
  if (!b)
    return model.failure ? <HomeError model={model} /> : <p role="status">Opening sample homes…</p>;
  const { panel, revision, filters, visits, pendingViewing: pending } = b;
  const inputs = { ...filters, maxPrice: filters.maxPrice || '', ...draft };
  const hasEdits =
    inputs.area !== filters.area ||
    Number(inputs.maxPrice) !== filters.maxPrice ||
    Number(inputs.beds) !== filters.beds;
  const act = (action: string, data: Record<string, unknown> = {}) => {
    void send(action, { ...data, revision });
  };
  const list = panel === 'saved' ? b.saved : panel === 'results' ? b.results : b.focus;
  const home = b.focus[0];
  const pendingHome =
    pending?.action === 'cancel' ? visits.find((v) => v.id === pending.receipt)?.home : home;
  const title = {
    results: 'Homes for sale',
    saved: 'Your shortlist',
    compare: 'Compare homes',
    detail: 'Property details',
    times: 'Choose a tour',
    receipt: 'Your tours',
  }[panel];
  const compare = list.find((h) => h.id === b.comparisonStart);
  return (
    <section className="hm" aria-label="Home search">
      <div className="hm-row">
        <span className="hm-kicker">
          {panel === 'results' ? filters.area + ' · ' : ''}
          {b.source}
        </span>
        <div>
          {!locked && (b.dirty || b.searched || b.saved.length > 0 || visits.length > 0) && (
            <button disabled={busy} onClick={() => void finish()}>
              Save for follow-up
            </button>
          )}
        </div>
      </div>
      <div className="hm-row">
        <h2 aria-live="polite">{title}</h2>
        <nav aria-label="Views">
          {panel !== 'results' && <button onClick={() => act('results')}>Results</button>}
          <button aria-pressed={panel === 'saved'} onClick={() => act('saved')}>
            <Heart size={15} /> {b.saved.length} saved
          </button>
          <button aria-pressed={panel === 'receipt'} onClick={() => act('receipt')}>
            <CalendarDays size={15} /> {visits.length} tours
          </button>
        </nav>
      </div>
      {model.notice && <p role="status">{model.notice}</p>}
      <HomeError model={model} />
      {panel === 'results' && (
        <form
          onSubmit={(event) => {
            event.preventDefault();
            act('search', inputs);
          }}
        >
          <label>
            City or region
            <input
              type="search"
              list="hm-areas"
              aria-label="City or region"
              autoComplete="off"
              name="area"
              disabled={model.searching}
              value={inputs.area}
              onChange={(e) => setDraft({ ...draft, area: e.currentTarget.value })}
              maxLength={180}
              onFocus={(e) => e.currentTarget.select()}
              placeholder="SF, San Jose…"
            />
            <datalist id="hm-areas">
              {markets.map((a) => (
                <option key={a} value={a} />
              ))}
            </datalist>
          </label>
          <label>
            Max price ($)
            <input
              type="number"
              min={1}
              max={100000000}
              placeholder="Any"
              name="maxPrice"
              disabled={model.searching}
              value={inputs.maxPrice}
              onChange={(e) => setDraft({ ...draft, maxPrice: e.currentTarget.value })}
            />
          </label>
          <label>
            Beds
            <select
              name="beds"
              disabled={model.searching}
              value={inputs.beds}
              onChange={(e) => setDraft({ ...draft, beds: e.currentTarget.value })}
            >
              {Array.from({ length: 11 }, (_, i) => (
                <option value={i} key={i}>
                  {i ? i + '+' : 'Any'}
                </option>
              ))}
            </select>
          </label>
          <button className="hm-primary" disabled={busy}>
            Search
          </button>
        </form>
      )}
      <div className="hm-markets" aria-label="Quick searches">
        {[
          'Bay Area',
          'San Francisco',
          'South Bay',
          'Santa Clara',
          'Palo Alto',
          'Sunnyvale',
          'San Jose',
          'NY / NJ',
          'New York City',
          'New Jersey',
        ].map((area) => (
          <button
            type="button"
            key={area}
            disabled={busy}
            aria-pressed={filters.area === area && panel === 'results'}
            onClick={() => act('search', { ...inputs, area })}
          >
            {area}
          </button>
        ))}
      </div>
      {panel === 'results' && b.searched && !list.length && (
        <div className="hm-adjust">
          <p role="status">No sample matches in {filters.area}. Try one change.</p>
          {b.suggestions?.map((f, i) => (
            <button key={i} onClick={() => act('search', f)}>
              {f.area !== filters.area
                ? 'Include ' + f.area
                : f.beds !== filters.beds
                  ? 'Try ' + f.beds + '+ beds'
                  : 'Raise maximum to ' + dollars(f.maxPrice)}
            </button>
          ))}
          <button onClick={() => act('search', { area: filters.area, beds: 0, maxPrice: 0 })}>
            Clear price and beds
          </button>
        </div>
      )}
      {panel === 'results' && hasEdits && (
        <p className="hm-note">
          Search to apply your edits.{' '}
          <button type="button" onClick={() => setDraft({})}>
            Use current filters
          </button>
        </p>
      )}
      {follow && (
        <p className="hm-note">
          Last criteria · {filters.area} ·{' '}
          {filters.maxPrice ? dollars(filters.maxPrice) + ' max' : 'Any price'} ·{' '}
          {filters.beds ? filters.beds + '+ bedrooms' : 'Any bedrooms'}
        </p>
      )}
      {pending && pendingHome && (
        <div className="hm-confirm" role="status">
          <strong>
            {pending.action === 'cancel'
              ? 'Cancel '
              : pending.action === 'change'
                ? 'Move tour to '
                : 'Tour '}
            {pendingHome.address} · {pending.slot.label}
          </strong>
          <p>Simulated viewing only. No one will be contacted.</p>
          <button
            className="hm-primary"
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
            Confirm {pending.action === 'cancel' ? 'cancellation' : 'tour'}
          </button>
          <button disabled={busy} onClick={() => act('clearSelection')}>
            Go back
          </button>
        </div>
      )}
      {panel === 'receipt' ? (
        <>
          {!visits.length && <p>No tours scheduled. Open a home and choose a time.</p>}
          {visits.map((v) => (
            <article className="hm-tour" key={v.id}>
              <HomePhoto home={v.home} />
              <div>
                <span className="hm-kicker">Simulated viewing · {v.id}</span>
                <h3>
                  {v.home.address} · {v.home.area}
                </h3>
                <p>{v.slot.label}</p>
                <button onClick={() => act('times', { id: v.home.id })}>Change time</button>
                <button disabled={busy} onClick={() => act('requestCancel', { receipt: v.id })}>
                  Cancel tour
                </button>
              </div>
            </article>
          ))}
        </>
      ) : panel === 'times' && home ? (
        <article className="hm-tour">
          <HomePhoto home={home} />
          <div>
            <h3>{home.address}</h3>
            <p>
              30 minutes · {home.area} ·{' '}
              {zoneFor(home.area) === 'America/New_York' ? 'Eastern' : 'Pacific'} time · Simulated
            </p>
            {!b.slots.length && <p>No shared openings. Try another home or reset.</p>}
            {b.slots.map((slot) => (
              <button
                key={slot.id}
                disabled={busy}
                aria-pressed={pending?.slot.id === slot.id}
                onClick={() => act('selectTime', { id: home.id, slot: slot.id })}
              >
                {slot.label}
              </button>
            ))}
          </div>
        </article>
      ) : (
        <>
          {compare && <p role="status">Select another home to compare with {compare.address}.</p>}
          {!list.length && !(panel === 'results' && b.searched) && (
            <p role="status">
              {panel === 'saved'
                ? 'Use the heart on any home to add it here.'
                : b.searched
                  ? 'No matching sample homes. Try a different area, budget or bedroom count.'
                  : 'Search the sample catalog to get started.'}
            </p>
          )}
          <div className={'hm-grid hm-' + panel}>
            {list.map((h) => {
              const liked = b.saved.some((item) => item.id === h.id);
              return (
                <article key={h.id}>
                  <button className="hm-open" onClick={() => act('detail', { id: h.id })}>
                    <HomePhoto home={h} />
                    <span className="hm-price">{dollars(h.price)}</span>
                    <strong>{h.address}</strong>
                    <span>
                      {h.area} · {h.beds} bd · {h.baths} ba
                      {h.sqft ? ' · ' + h.sqft.toLocaleString('en-US') + ' ft²' : ''}
                    </span>
                  </button>
                  <button
                    className="hm-heart"
                    aria-label={(liked ? 'Remove ' : 'Save ') + h.address}
                    aria-pressed={liked}
                    onClick={() => act(liked ? 'remove' : 'save', { id: h.id })}
                  >
                    <Heart fill={liked ? 'currentColor' : 'none'} size={18} />
                  </button>
                  {(panel === 'compare' || panel === 'detail') && <p>{h.feature}</p>}
                  <div>
                    {list.length > 1 && panel !== 'compare' && (
                      <button
                        aria-pressed={compare?.id === h.id}
                        disabled={busy}
                        onClick={() =>
                          compare && compare.id !== h.id
                            ? act('compare', { ids: compare.id + ',' + h.id })
                            : act(compare ? 'clearSelection' : 'startCompare', { id: h.id })
                        }
                      >
                        {compare?.id === h.id ? 'Cancel' : 'Compare'}
                      </button>
                    )}
                    <button onClick={() => act('times', { id: h.id })}>
                      Tour <ArrowRight size={14} />
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        </>
      )}
    </section>
  );
}
