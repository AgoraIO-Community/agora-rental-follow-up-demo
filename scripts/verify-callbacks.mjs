import { execFileSync } from 'node:child_process';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const preview = (...args) =>
  JSON.parse(execFileSync(process.execPath, ['scripts/preview-callbacks.mjs', ...args])).contacts;
const records = JSON.parse(readFileSync('public/callbacks/inquiries.json', 'utf8'));
const group = preview();
assert.equal(group.length, 3);
for (const contact of group) {
  const { inquiry_id, search_context } = contact.values;
  assert.deepEqual(preview(inquiry_id), [contact]);
  assert.deepEqual(JSON.parse(search_context), records[inquiry_id]);
}
assert.equal(records['lead-02'].resultIds.length, 0);
assert.equal(records['lead-01'].viewing.homeId, 'h1');
console.log('Single and group campaign previews match their individual inquiries.');
