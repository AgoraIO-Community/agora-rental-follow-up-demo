import { openings } from '../lib/scenario-knowledge';
import { getConversationContext, getDemoDates } from '../lib/prompt-context';
import assert from 'node:assert/strict';
import { getScenarioConfig, getScenarioPrompt } from '../lib/agent-config';
import { getScenarioPresentation } from '../lib/presentation';
const config = getScenarioConfig();
assert.equal(config.id, 'real-estate-follow-up');
assert.equal(getScenarioPresentation().id, config.id);
for (const key of ['role', 'workflow', 'guardrails', 'greeting'] as const) assert.ok(config[key]);
assert.match(getScenarioPrompt(), /Tools are offline/);
assert.match(getScenarioPrompt(config.id, new Date(), {}, true), /simulated follow-up/);
assert.match(getScenarioPrompt(config.id, new Date(), {}), /FindHomes/);
// Calendar regressions: U.S. dates can differ from UTC and offsets change with DST.
const localNight = getConversationContext('America/New_York', new Date('2026-11-05T02:30:00Z'));
assert.match(localNight, /Current local date: 2026-11-04/);
assert.match(localNight, /UTC-05:00/);
assert.match(
  getConversationContext('America/New_York', new Date('2026-03-08T06:30:00Z')),
  /UTC-05:00/,
);
assert.match(
  getConversationContext('America/New_York', new Date('2026-03-08T07:30:00Z')),
  /UTC-04:00/,
);
assert.match(
  getConversationContext('America/Chicago', new Date('2026-07-01T03:30:00Z')),
  /Current local date: 2026-06-30/,
);
assert.match(
  getConversationContext('America/New_York', new Date('2026-12-31T17:00:00Z')),
  /2027-01-01 Friday/,
);
assert.match(
  getConversationContext('America/New_York', new Date('2028-02-28T17:00:00Z')),
  /2028-02-29 Tuesday; 2028-03-01 Wednesday/,
);
console.log('Prompt local-date, DST and calendar regressions passed.');

// Public demo windows must follow business-local dates through leap days and year boundaries.
assert.equal(getDemoDates('America/New_York', new Date('2026-11-05T02:30:00Z'))[0], '2026-11-04');
const leapDemoDates = getDemoDates('America/New_York', new Date('2028-02-28T17:00:00Z'));
assert.equal(leapDemoDates[1], '2028-02-29');
assert.equal(leapDemoDates[2], '2028-03-01');
assert.equal(new Set(leapDemoDates).size, 29);
assert.equal(getDemoDates('America/Chicago', new Date('2026-12-31T18:00:00Z'))[28], '2027-01-28');

for (const date of ['2027-03-12', '2027-11-05', '2026-12-31', '2028-02-28']) {
  const now = new Date(date + 'T18:00:00Z');
  const dates = getDemoDates('America/Los_Angeles', now);
  for (const seed of [0, 1, 2]) {
    const slots = openings(seed, now);
    assert.equal(slots.length, [4, 5, 2][seed]);
    assert.equal(new Set(slots.map((t) => t.id)).size, slots.length);
    for (const t of slots) {
      assert.ok(dates.slice(1, 4).includes(t.startsAt.slice(0, 10)));
      assert.equal(Date.parse(t.endsAt) - Date.parse(t.startsAt), 1800000);
      if (seed === 2) assert.equal(t.startsAt.slice(0, 10), dates[2]);
    }
  }
}
const spring = openings(0, new Date('2027-03-12T18:00:00Z'));
assert.ok(spring[0].startsAt.endsWith('-08:00') && spring[2].startsAt.endsWith('-07:00'));
const fall = openings(0, new Date('2027-11-05T18:00:00Z'));
assert.ok(fall[0].startsAt.endsWith('-07:00') && fall[2].startsAt.endsWith('-08:00'));
