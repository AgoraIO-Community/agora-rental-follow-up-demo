import assert from 'node:assert/strict';
import { searchRepliers } from '../lib/repliers';

async function verify() {
  delete process.env.REDIS_URL;
  delete process.env.VERCEL_ENV;
  delete process.env.VERCEL;
  const original = { fetch, now: Date.now, key: process.env.REPLIERS_API_KEY };
  const filters = { area: 'Santa Clara', maxPrice: 0, beds: 0 };
  const address = {
    city: 'Santa Clara',
    state: 'CA',
    neighborhood: 'Santa Clara',
    streetNumber: '21',
    streetName: 'Example',
    streetSuffix: 'Dr',
  };
  const details = { numBedrooms: '2', numBathrooms: 1.5, sqft: '1000-1200', propertyType: 'Condo' };
  const row = {
    address,
    details,
    mlsNumber: 'A123',
    status: 'A',
    type: 'Sale',
    listPrice: '320000',
    images: ['area/IMG-A123_1.jpg'],
  };
  const invalid = [
    { status: 'U' },
    { type: 'Lease' },
    { address: { ...address, state: 'MN' } },
    { address: { ...address, city: 'Dallas' } },
    { details: {} },
    { listPrice: null },
    { images: ['https://example.com/pic.jpg'] },
    { images: ['../remote.jpg'] },
  ].map((patch, i) => ({ ...row, mlsNumber: 'X' + i, ...patch }));
  let now = 100000;
  const requests: URL[] = [];
  let reply = () => Response.json({ listings: [row, row, ...invalid, null] });
  try {
    Date.now = () => now;
    globalThis.fetch = async (input, init) => {
      assert.equal(new Headers(init?.headers).get('REPLIERS-API-KEY'), 'mock-only');
      const url = new URL(String(input));
      assert.equal(url.origin + url.pathname, 'https://api.repliers.io/listings');
      assert.ok(!url.href.includes('mock-only'));
      requests.push(url);
      return reply();
    };
    delete process.env.REPLIERS_API_KEY;
    await assert.rejects(searchRepliers(filters), /not configured/);
    process.env.REPLIERS_API_KEY = 'mock-only';
    const [first, second] = await Promise.all([searchRepliers(filters), searchRepliers(filters)]);
    assert.equal(requests.length, 1);
    assert.equal(requests[0].searchParams.get('city'), 'Santa Clara');
    assert.equal(requests[0].searchParams.has('maxPrice'), false);
    assert.equal(requests[0].searchParams.has('minBedrooms'), false);
    assert.deepEqual(first, [
      {
        id: 'r-A123',
        area: 'Santa Clara',
        address: '21 Example Dr',
        price: 320000,
        beds: 2,
        baths: 1.5,
        sqft: null,
        photo: 'https://cdn.repliers.io/area/IMG-A123_1.jpg?class=medium',
        feature: 'Condo',
      },
    ]);
    first.pop();
    assert.equal(second.length, 1);
    const local = { area: 'South Bay', beds: 2, maxPrice: 320000 };
    await assert.rejects(searchRepliers(local), /busy/);
    now += 1000;
    assert.equal((await searchRepliers(local)).length, 1);
    assert.deepEqual(requests[1].searchParams.getAll('city'), [
      'Santa Clara',
      'Palo Alto',
      'Sunnyvale',
      'San Jose',
    ]);
    assert.equal(requests[1].searchParams.get('minBedrooms'), '2');
    assert.equal(requests[1].searchParams.get('maxPrice'), '320000');
    for (const patch of [{ beds: 3 }, { maxPrice: 300000 }, { area: 'New Jersey' }]) {
      now += 1000;
      assert.deepEqual(await searchRepliers({ ...local, ...patch }), []);
    }
    now += 31000;
    reply = () => new Response('', { status: 429, headers: { 'retry-after': '3' } });
    await assert.rejects(searchRepliers(filters), { retryAfterMs: 3000 });
    now += 2000;
    reply = () => Response.json({});
    await assert.rejects(searchRepliers(filters), /busy/);
    now += 1000;
    await assert.rejects(searchRepliers(filters), /Invalid property/);
    now += 1000;
    reply = () => Response.json({ listings: [] });
    assert.deepEqual(await searchRepliers(filters), []);
    now += 1000;
    reply = () =>
      Response.json({
        listings: [{ ...row, address: { ...address, city: 'New York', state: 'NY' } }],
      });
    for (const area of ['NY/NJ', 'NY / NJ', 'New York and New Jersey']) {
      const results = await searchRepliers({ ...filters, area });
      assert.equal(results[0].area, 'New York City');
      assert.deepEqual(requests.at(-1)?.searchParams.getAll('city'), [
        'New York',
        'Jersey City',
        'Hoboken',
        'Montclair',
      ]);
    }
    now += 1000;
    await searchRepliers({ ...filters, area: 'Bay Area, New Jersey' });
    assert.equal(requests.at(-1)?.searchParams.getAll('city').length, 8);
    await assert.rejects(searchRepliers({ ...filters, area: 'Dallas' }), /Invalid property/);
    console.log('Repliers mock checks passed.');
  } finally {
    globalThis.fetch = original.fetch;
    Date.now = original.now;
    if (original.key === undefined) delete process.env.REPLIERS_API_KEY;
    else process.env.REPLIERS_API_KEY = original.key;
  }
}
void verify();
