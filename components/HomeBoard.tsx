'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import type { RTMClient } from 'agora-rtm';
import { Heart, CalendarDays, ArrowRight } from 'lucide-react';
import { dollars, publisher, type Board, type Home } from '@/lib/homes';
import { markets, zoneFor } from '@/lib/markets';
import './homes.css';

const storage = 'riley.search.v2';
async function request(body: Record<string, unknown>) {
  const response = await fetch('/api/homes', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Home-Demo': 'browser' },
    body: JSON.stringify(body),
  });
  return response.json();
}
export function useHomes(rtm: RTMClient | null, channel?: string) {
  const [board, setBoard] = useState<Board>();
  const [follow, setFollow] = useState(false);
  const [available, setAvailable] = useState(false);
  const [tools, setTools] = useState(false);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const key = useRef('');
  const saved = useRef('');
  const queue = useRef(Promise.resolve());
  const send = useCallback((action: string, data: Record<string, unknown> = {}) => {
    setBusy(true);
    queue.current = queue.current
      .then(async () => {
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
              setError(result.error);
              return;
            }
            if (key.current) void request({ action: 'close', key: key.current }).catch(() => {});
            key.current = result.key;
            setTools(result.tools);
            setBoard(result.board);
            setFollow(result.follow);
            setError('');
            return;
          }
          if (!key.current) return;
          const result = await request({ key: key.current, action, ...data });
          if (result.board) setBoard(result.board);
          setError(result.error ?? '');
          if (result.saved) {
            saved.current = result.saved;
            setAvailable(true);
            try {
              localStorage.setItem(storage, result.saved);
              setNotice('Saved on this device. Choose Follow-up to resume.');
            } catch {
              setError('Storage unavailable. Follow-up works until this page closes.');
            }
          }
        } catch {
          setError('Cannot reach the home search service. Please retry.');
        }
      })
      .finally(() => setBusy(false));
    return queue.current;
  }, []);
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
  return { board, key, follow, available, error, busy, tools, send, finish, notice };
}
type Model = ReturnType<typeof useHomes>;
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
  const { board: b, send, busy, error, follow, finish } = model;
  const [first, setFirst] = useState('');
  const [pending, setPending] = useState<{
    revision: number;
    action: string;
    label: string;
    slot?: string;
    receipt?: string;
  }>();
  if (!b) return <p role="status">{error || 'Opening sample homes…'}</p>;
  const { panel, revision, filters, visits } = b;
  const act = (action: string, data: Record<string, unknown> = {}) => {
    setFirst('');
    setPending(undefined);
    void send(action, { ...data, revision });
  };
  const list = panel === 'saved' ? b.saved : panel === 'results' ? b.results : b.focus;
  const home = b.focus[0];
  const prior = visits.find((v) => v.home.id === home?.id);
  const title = {
    results: 'Homes for sale',
    saved: 'Your shortlist',
    compare: 'Compare homes',
    detail: 'Property details',
    times: 'Choose a tour',
    receipt: 'Your tours',
  }[panel];
  const compare = list.find((h) => h.id === first);
  return (
    <section className="hm" aria-label="Home search">
      <div className="hm-row">
        <span className="hm-kicker">
          {panel === 'results' ? filters.area + ' · ' : ''}
          {b.source}
        </span>
        <div>
          {!locked && (b.searched || b.saved.length > 0 || visits.length > 0) && (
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
      {error && (
        <p role="alert">
          {error} <button onClick={() => act('read')}>Retry</button>
        </p>
      )}
      {panel === 'results' && (
        <form
          key={JSON.stringify(filters) + revision}
          onSubmit={(event) => {
            event.preventDefault();
            act('search', Object.fromEntries(new FormData(event.currentTarget)));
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
              defaultValue={filters.area}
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
              defaultValue={filters.maxPrice || ''}
            />
          </label>
          <label>
            Beds
            <select name="beds" defaultValue={filters.beds}>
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
            onClick={() => act('search', { ...filters, area })}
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
      {follow && (
        <p className="hm-note">
          Last criteria · {filters.area} ·{' '}
          {filters.maxPrice ? dollars(filters.maxPrice) + ' max' : 'Any price'} ·{' '}
          {filters.beds ? filters.beds + '+ bedrooms' : 'Any bedrooms'}
        </p>
      )}
      {pending?.revision === revision && (
        <div className="hm-confirm" role="status">
          <strong>{pending.label}</strong>
          <p>Simulated viewing only. No one will be contacted.</p>
          <button
            className="hm-primary"
            disabled={busy}
            onClick={() =>
              act(pending.action, {
                id: home?.id,
                slot: pending.slot,
                receipt: pending.receipt,
                confirmed: true,
              })
            }
          >
            Confirm {pending.action === 'cancel' ? 'cancellation' : 'tour'}
          </button>
          <button onClick={() => setPending(undefined)}>Go back</button>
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
                <button
                  onClick={() =>
                    setPending({
                      revision,
                      receipt: v.id,
                      action: 'cancel',
                      label: 'Cancel ' + v.home.address + ' · ' + v.slot.label + '?',
                    })
                  }
                >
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
                aria-pressed={pending?.slot === slot.id}
                onClick={() =>
                  setPending({
                    revision,
                    slot: slot.id,
                    receipt: prior?.id,
                    action: prior ? 'change' : 'book',
                    label: (prior ? 'Move tour to ' : 'Tour ') + home.address + ' · ' + slot.label,
                  })
                }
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
                        onClick={() =>
                          compare && compare.id !== h.id
                            ? act('compare', { ids: compare.id + ',' + h.id })
                            : setFirst(compare ? '' : h.id)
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
