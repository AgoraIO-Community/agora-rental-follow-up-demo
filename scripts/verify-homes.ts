import { homes } from '../lib/scenario-knowledge';
import { dollars } from '../lib/homes';
import { cities, parseArea } from '../lib/markets';
import assert from 'node:assert/strict';
import {
  start,
  run,
  snapshot,
  callbackLine,
  bind,
  searchSummary,
  context,
  sessionFor,
  finish,
  recordViewingTurn,
} from '../lib/home-session';
import { viewingSignal } from '../lib/viewing-confirmation';
import { POST } from '../app/api/homes/route';
import { NextRequest } from 'next/server';

async function verifyVoiceConsent() {
  const session = start().session;
  const board = session.board;
  bind(session, 'voice-test');
  const click = (action: string, data: object = {}) =>
    run(session, { action, ...data, revision: board.revision });
  const speak = (role: 'agent' | 'user', text: string) => {
    const signal = viewingSignal(board, { role, text, id: 'turn' });
    assert.ok(signal);
    return recordViewingTurn(session, 'voice-test', board.revision, signal);
  };
  const write = (action: string, fields: object) =>
    run(session, { action, ...fields, confirmed: true, revision: board.revision }, 'voice');
  const check = (verb: string) => {
    const label = board.pendingViewing!.slot.label.replace(' · ', ' from ');
    return 'Should I ' + verb + ' the tour at 214 Linden Row on ' + label + '?';
  };
  await click('times', { id: 'h1' });
  const [first, second] = board.slots;
  const book = { id: 'h1', slot: first.id };
  await click('selectTime', book);
  const recap = check('book');
  const agent = { id: 'same-turn', role: 'agent' as const };
  assert.equal(viewingSignal(board, { ...agent, text: recap.slice(0, 16) }), 'clear');
  assert.equal(viewingSignal(board, { ...agent, text: recap }), 'recap');
  assert.equal(viewingSignal(board, { ...agent, text: recap, streaming: true }), undefined);
  assert.equal(viewingSignal(board, { ...agent, text: check('confirm cancellation of') }), 'clear');
  assert.equal(await write('book', book), 'confirmation_required');
  speak('user', 'Yes');
  assert.equal(await write('book', book), 'confirmation_required');
  speak('agent', check('book').replace('214 Linden Row', '118 Willow Bend'));
  speak('user', 'Yes');
  assert.equal(await write('book', book), 'confirmation_required');
  speak('agent', check('book'));
  speak('user', 'Yes, but change the time.');
  assert.equal(await write('book', book), 'confirmation_required');
  speak('agent', check('book'));
  assert.equal(recordViewingTurn(session, 'other', board.revision, 'accepted'), false);
  assert.equal(recordViewingTurn(session, 'voice-test', board.revision - 1, 'accepted'), false);
  assert.equal(await write('book', book), 'confirmation_required');
  assert.equal(board.visits.length, 0);
  speak('agent', check('book'));
  speak('user', 'Yes, please confirm that simulated tour.');
  assert.equal(await write('book', book), undefined);
  const receipt = board.visits[0].id;
  await click('times', { id: 'h1' });
  const move = { ...book, receipt, slot: second.id };
  assert.equal(await write('change', move), 'confirmation_required');
  assert.equal(board.visits[0].slot.id, first.id);
  speak('agent', check('reschedule'));
  const changing = write('change', move);
  assert.equal(board.visits[0].slot.id, first.id);
  speak('user', 'Yes, please confirm the change.');
  await changing;
  assert.equal(board.visits[0].slot.id, second.id);
  assert.equal(await write('cancel', { receipt }), 'confirmation_required');
  speak('agent', check('cancel'));
  speak('user', 'No, leave it as is.');
  assert.equal(await write('cancel', { receipt }), 'confirmation_required');
  assert.equal(board.visits.length, 1);
  speak('agent', check('cancel'));
  speak('user', 'Yes');
  bind(session, 'new-call');
  assert.equal(await write('cancel', { receipt }), 'confirmation_required');
  assert.equal(board.visits.length, 1);
  recordViewingTurn(session, 'new-call', board.revision, 'recap');
  recordViewingTurn(session, 'new-call', board.revision, 'accepted');
  await write('cancel', { receipt });
  assert.equal(board.visits.length, 0);
}

async function verifyVoiceDrafts() {
  const { session } = start();
  const board = session.board;
  bind(session, 'callback');
  const request = (action: string, args: object = {}) =>
    run(session, { action, revision: board.revision, ...args }, 'voice');
  const confirm = () => run(session, { action: 'confirmViewing' }, 'voice');
  const signal = (type: 'recap' | 'accepted' | 'clear', replyId?: string) =>
    recordViewingTurn(session, 'callback', board.revision, type, replyId);

  await assert.rejects(confirm(), /No pending/);
  await request('times', { id: 'h1' });
  const [first, second] = board.slots;
  await request('book', { id: 'h1', slot: first.id });
  signal('recap');
  signal('accepted', 'one');
  signal('clear', 'one');
  signal('accepted', 'different');
  assert.equal(await confirm(), 'confirmation_required');
  assert.equal(board.visits.length, 0);
  signal('recap');
  signal('accepted', 'two');
  await confirm();
  const receipt = board.visits[0].id;

  await request('times', { id: 'h1' });
  await assert.rejects(request('change', { receipt: 'missing', slot: second.id }));
  await request('change', { receipt, slot: second.id });
  assert.equal(context(board).pendingViewing?.id, 'h1');
  assert.equal(board.visits[0].slot.id, first.id);
  signal('recap');
  const committing = confirm();
  signal('accepted', 'three');
  await committing;
  assert.equal(board.visits[0].id, receipt);
  assert.equal(board.visits[0].slot.id, second.id);

  await request('cancel', { receipt });
  signal('recap');
  signal('accepted', 'four');
  signal('clear', 'four');
  assert.ok(!session.consent?.accepted);
  signal('accepted', 'four');
  await confirm();
  assert.equal(board.visits.length, 0);
  await assert.rejects(confirm(), /No pending/);
}

async function verifySelections() {
  const session = start().session;
  const b = session.board;
  const act = (action: string, data: object = {}) =>
    run(session, { action, revision: b.revision, ...data });
  await act('detail', { id: 'h1' });
  await act('results');
  await act('startCompare', { id: 'h2' });
  assert.deepEqual(
    context(b).selected.map((h) => h.id),
    ['h2'],
  );
  assert.equal(start(snapshot(session)).session.board.comparisonStart, undefined);
  await act('clearSelection');
  assert.deepEqual(context(b).selected, []);
  await act('times', { id: 'h1' });
  const [first, second] = b.slots;
  await act('selectTime', { id: 'h1', slot: first.id });
  const stale = b.revision;
  await act('selectTime', { id: 'h1', slot: second.id });
  await act('save', { id: 'h1' });
  assert.equal(context(b).pendingViewing?.slot.id, second.id);
  assert.equal(context(b).spokenSummary, undefined);
  assert.equal(start(snapshot(session)).session.board.pendingViewing, undefined);
  assert.equal(b.visits.length, 0);
  const old = { id: 'h1', slot: first.id, confirmed: true };
  await assert.rejects(act('book', { ...old, revision: stale }), /Selection changed/);
  await assert.rejects(act('book', old), /selected viewing changed/);
  await act('book', { ...old, slot: second.id });
  assert.equal(context(b).pendingViewing, undefined);
  const receipt = b.visits[0].id;
  await act('times', { id: 'h1' });
  await act('selectTime', { id: 'h1', slot: first.id });
  assert.equal(context(b).pendingViewing?.action, 'change');
  await act('clearSelection');
  assert.equal(context(b).pendingViewing, undefined);
  await act('receipt');
  await act('requestCancel', { receipt });
  assert.equal(context(b).pendingViewing?.receipt, receipt);
  await act('cancel', { receipt, confirmed: true });
  finish(session);
  await act('remove', { id: 'h1' });
  assert.equal(b.dirty, true);
  assert.equal(b.searched, false);
  const restored = start(finish(session)).session.board;
  assert.equal(restored.dirty, false);
  assert.deepEqual(restored.saved, []);
  assert.deepEqual(restored.visits, []);
  assert.doesNotMatch(callbackLine(restored), /saved|tour/);
}

async function verifyTimeBoundaries() {
  const original = Date.now;
  let now = Date.parse('2026-12-16T06:00:00Z');
  Date.now = () => now;
  try {
    const session = start().session;
    session.seed = 0;
    await run(session, { action: 'search', area: 'NYC, SF', maxPrice: 0, beds: 0, revision: 0 });
    await run(session, { action: 'times', id: 'h13', revision: 1 });
    const [booked, alternative] = session.board.slots.slice(2);
    await run(session, {
      action: 'book',
      id: 'h13',
      slot: booked.id,
      confirmed: true,
      revision: 2,
    });
    const saved = snapshot(session);
    for (const time of ['2026-12-17T23:59:00Z', '2026-12-18T00:01:00Z']) {
      now = Date.parse(time);
      const follow = start(saved).session;
      await run(follow, { action: 'times', id: 'h7', revision: 3 });
      const resumed = start(snapshot(follow)).session;
      await run(resumed, { action: 'times', id: 'h13', revision: 4 });
      assert.deepEqual(resumed.board.slots, [alternative]);
    }
    // Eastern openings can also expire while Pacific still has a future slot.
    now = Date.parse('2026-12-16T18:00:00Z');
    const east = start().session;
    east.seed = 0;
    await run(east, { action: 'search', area: 'NYC, SF', maxPrice: 0, beds: 0, revision: 0 });
    const both = snapshot(east);
    now = Date.parse('2026-12-18T22:00:00Z');
    const resumed = start(both).session;
    await run(resumed, { action: 'times', id: 'h13', revision: 1 });
    assert.equal(resumed.board.slots[0].startsAt, '2026-12-19T10:00:00-05:00');
    await run(resumed, { action: 'times', id: 'h7', revision: 2 });
    assert.equal(resumed.board.slots[0].startsAt, '2026-12-18T15:30:00-08:00');

    const call = start();
    now += 55 * 60000;
    bind(call.session, 'test');
    now += 6 * 60000;
    assert.equal(sessionFor(call.key), call.session);
    await run(call.session, { action: 'read' });
    now += 59 * 60000;
    assert.equal(sessionFor(call.key), call.session);
    now += 60000;
    assert.equal(sessionFor(call.key), undefined);
    now = call.session.expires;
    assert.throws(() => start(snapshot(call.session)), /expired/);
  } finally {
    Date.now = original;
  }
}

async function verify() {
  delete process.env.REDIS_URL;
  delete process.env.VERCEL_ENV;
  delete process.env.VERCEL;
  delete process.env.REPLIERS_API_KEY;
  await verifyVoiceConsent();
  await verifyVoiceDrafts();
  await verifySelections();
  await verifyTimeBoundaries();
  assert.equal(homes.length, 18);
  assert.equal(new Set(homes.map((h) => h.id)).size, 18);
  assert.equal(new Set(homes.map((h) => h.address)).size, 18);
  const test = start().session;
  const find = (area: string, beds = 0, maxPrice = 0) =>
    run(test, { action: 'search', area, beds, maxPrice, revision: test.board.revision });
  for (const [market, count] of [['Bay Area', 12], ['New York City', 3], ['New Jersey', 3]] as const) {
    await find(market);
    assert.equal(test.board.results.length, count);
  }
  for (const city of cities) {
    await find(city);
    assert.ok(test.board.results.length && test.board.results.every((h) => h.area === city));
  }
  assert.equal(parseArea('San José, CA'), 'San Jose');
  await find('SF');
  assert.equal(test.board.results.length, 3);
  await find('San Jose or Santa Clara', 3, 1500000);
  assert.equal(test.board.results.length, 2);
  assert.deepEqual(searchSummary(test.board).matchesByCity, { 'San Jose': 1, 'Santa Clara': 1 });
  const cheapest = Math.min(...test.board.results.map((h) => h.price));
  assert.equal(searchSummary(test.board).spokenSummary, `I found 2 matching homes starting at ${dollars(cheapest)}.`);
  await find('Silicon Valley');
  assert.equal(new Set(test.board.results.map((h) => h.area)).size, 4);
  await find('Palo Alto', 3, 1500000);
  assert.equal(test.board.results.length, 0);
  assert.match(searchSummary(test.board).spokenSummary, /no matches/);
  assert.ok(test.board.suggestions?.some((f) => f.area === 'Bay Area'));
  await find('NY/NJ', 3, 1500000);
  assert.equal(test.board.results.length, 2);
  await run(test, { action: 'times', id: test.board.results[0].id, revision: test.board.revision });
  assert.ok(test.board.slots[0].label.endsWith(' ET'));
  const offer = context(test.board).spokenSummary!;
  assert.doesNotMatch(offer, /[*•·\n]|(?:^|[:\s])(?:-|\d+[.)])\s/);
  assert.equal(offer.match(/ ET/g)?.length, Math.min(2, test.board.slots.length));
  for (const slot of test.board.slots.slice(0, 2))
    assert.ok(offer.includes(slot.label.replace(' · ', ' from ')));
  await assert.rejects(find('Dallas'), /coverage/);
  const initial = start();
  const search = { action: 'search', area: 'South Bay', beds: 3, maxPrice: 200000, revision: 0 };
  await run(initial.session, search);
  const empty = snapshot(initial.session);
  assert.throws(() => start(empty.replace('South Bay', 'Dallas')));
  const follow = start(empty).session;
  assert.match(callbackLine(follow.board), /no matches/);
  await run(follow, { ...search, maxPrice: 1500000, revision: 1 });
  const next = start(snapshot(follow)).session;
  const b = next.board;
  assert.equal(b.filters.beds, 3);
  assert.deepEqual(
    b.results.map((h) => h.id),
    ['h1', 'h6'],
  );
  const act = (action: string, args: object = {}) =>
    run(next, { action, revision: b.revision, ...args });
  await act('detail', { id: 'h1' });
  assert.equal(context(b).spokenSummary, '214 Linden Row in Santa Clara is listed for $1,465,000.');
  await act('compare', { ids: 'h6,h1' });
  for (const h of b.focus) {
    assert.ok(context(b).spokenSummary?.includes(h.address));
    assert.ok(context(b).spokenSummary?.includes(dollars(h.price)));
  }
  assert.equal(b.focus[0].id, 'h6');
  await act('save', { id: 'h1' });
  await act('times', { id: 'h1' });
  assert.ok(b.slots[0].label.endsWith(' PT'));
  const original = b.slots[0].id;
  const book = { action: 'book', id: 'h1', slot: original, revision: b.revision, confirmed: true };
  await assert.rejects(run(next, { ...book, confirmed: false }));
  await run(next, book);
  await run(next, book);
  assert.equal(b.visits.length, 1);
  const receipt = b.visits[0].id;
  await act('times', { id: 'h6' });
  assert.ok(!b.slots.some((s) => s.id === original));
  await act('times', { id: 'h1' });
  await assert.rejects(act('change', { confirmed: true, id: 'h1', receipt, slot: 'bad' }));
  assert.equal(b.visits[0].slot.id, original);
  const slot = b.slots[0].id;
  await act('change', { confirmed: true, id: 'h1', receipt, slot });
  assert.equal(b.visits[0].slot.id, slot);
  const resumed = start(snapshot(next));
  assert.equal(resumed.session.board.visits[0].id, receipt);
  assert.equal(resumed.session.board.saved.length, 1);
  await assert.rejects(
    run(initial.session, { action: 'cancel', confirmed: true, receipt, revision: 1 }),
  );
  await act('cancel', { confirmed: true, receipt });
  await act('times', { id: 'h1' });
  assert.ok(b.slots.some((s) => s.id === slot));
  const restored = resumed.session.board;
  await run(resumed.session, { action: 'times', id: 'h1', revision: restored.revision });
  const token = bind(resumed.session, 'demo');
  const read = () =>
    POST(
      new NextRequest('http://localhost/api/homes', {
        method: 'POST',
        headers: { authorization: 'Bearer ' + resumed.key + '.' + token },
        body: '{"action":"read"}',
      }),
    );
  const response = await read();
  assert.equal(response.status, 200);
  const { board: spokenBoard } = await response.json();
  assert.match(spokenBoard.spokenSummary, / PT/);
  assert.deepEqual(spokenBoard.slots, restored.slots);
  bind(resumed.session, 'other');
  assert.equal((await read()).status, 401);
  console.log('Search, saved follow-up, calendar state and tool authorization passed.');
}
void verify();
