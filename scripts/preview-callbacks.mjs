// Offline preview only. No provider client or network requests.
import { readFileSync } from 'node:fs';
const read = (file) =>
  readFileSync(new URL('../public/callbacks/' + file, import.meta.url), 'utf8');
const [header, ...rows] = read('contacts.csv').trim().split(/\r?\n/);
if (header !== 'phone,inquiry_id') throw Error('Expected phone,inquiry_id');
const records = JSON.parse(read('inquiries.json'));
const seen = new Set();
const inquiries = new Set();
const contacts = rows
  .map((row) => {
    const fields = row.split(',');
    const [phone, id] = fields;
    if (fields.length !== 2 || !/^\+1[2-9]\d{2}55501\d{2}$/.test(phone) || seen.has(phone))
      throw Error('Use unique fictional +1 NPA 555 01xx numbers only.');
    if (!/^lead-\d+$/.test(id) || !Object.hasOwn(records, id)) throw Error('Missing inquiry.');
    if (inquiries.has(id)) throw Error('Each inquiry belongs to one recipient.');
    inquiries.add(id);
    seen.add(phone);
    const record = records[id];
    if (
      !Array.isArray(record.resultIds) ||
      !Array.isArray(record.savedIds) ||
      !Number.isInteger(record.beds) ||
      !Number.isInteger(record.maxPrice) ||
      typeof record.area !== 'string'
    )
      throw Error('Invalid search context.');
    return { phone, values: { inquiry_id: id, search_context: JSON.stringify(record) } };
  })
  .filter((contact) => !process.argv[2] || contact.values.inquiry_id === process.argv[2]);
if (!contacts.length) throw Error('No matching contacts.');
console.log(
  JSON.stringify(
    {
      name: 'South Bay follow-up preview',
      agent_id: 'REPLACE_AGENT_ID',
      transport: { type: 'telephony', from: ['REPLACE_NUMBER_ID'] },
      contacts,
      schedule: { mode: 'immediate' },
      pacing: { max_concurrent: 1, max_calls_per_second: 1 },
    },
    null,
    2,
  ),
);
