import { cities, parseArea } from '../lib/markets';
import assert from 'node:assert/strict';
import { start, run, snapshot, callbackLine, bind, searchSummary } from '../lib/home-session';
import { POST } from '../app/api/homes/route';
import { NextRequest } from 'next/server';

async function verify() {
  delete process.env.REPLIERS_API_KEY;
  const test = start().session;
  const find = (area: string, beds = 0, maxPrice = 0) =>
    run(test, { action: 'search', area, beds, maxPrice, revision: test.board.revision });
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
  await find('Silicon Valley');
  assert.equal(new Set(test.board.results.map((h) => h.area)).size, 4);
  await find('Palo Alto', 3, 1500000);
  assert.equal(test.board.results.length, 0);
  assert.ok(test.board.suggestions?.some((f) => f.area === 'Bay Area'));
  await find('NY/NJ', 3, 1500000);
  assert.equal(test.board.results.length, 2);
  await run(test, { action: 'times', id: test.board.results[0].id, revision: test.board.revision });
  assert.ok(test.board.slots[0].label.endsWith(' ET'));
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
  await act('compare', { ids: 'h6,h1' });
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
  const token = bind(resumed.session, 'demo');
  const read = () =>
    POST(
      new NextRequest('http://localhost/api/homes', {
        method: 'POST',
        headers: { authorization: 'Bearer ' + resumed.key + '.' + token },
        body: '{"action":"read"}',
      }),
    );
  assert.equal((await read()).status, 200);
  bind(resumed.session, 'other');
  assert.equal((await read()).status, 401);
  console.log('Search, saved follow-up, calendar state and tool authorization passed.');
}
void verify();
