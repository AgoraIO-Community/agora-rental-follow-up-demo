import type { Home } from './homes';
import { getDemoDates } from './prompt-context';
import conflict from './viewing-scenarios/conflict.json';
import daytime from './viewing-scenarios/weekday.json';
import evening from './viewing-scenarios/evening.json';

export const zone = 'America/Chicago';
const examples: [string, string, number, number, number, number, string][] = [
  ['214 Linden Row', 'North Loop', 465000, 3, 2, 1580, 'Vaulted living room and a shaded porch'],
  ['68 Fern Terrace', 'Riverside', 385000, 2, 2, 1270, 'Single level with a fenced patio'],
  [
    '512 Cypress Walk',
    'Mueller',
    535000,
    3,
    2.5,
    1820,
    'Townhome with a roof deck and home office',
  ],
  [
    '723 Sol Court',
    'Riverside',
    625000,
    4,
    3,
    2380,
    'Courtyard, covered terrace and two-car garage',
  ],
  ['42 Laurel Way', 'North Loop', 349000, 2, 1, 1090, 'Covered front porch and detached studio'],
  ['118 Willow Bend', 'Mueller', 489000, 3, 2, 1690, 'Open kitchen with a garden terrace'],
];
export const homes: Home[] = examples.map(
  ([address, area, price, beds, baths, sqft, feature], photo) => ({
    id: 'h' + (photo + 1),
    address,
    area,
    price,
    beds,
    baths,
    sqft,
    feature,
    photo,
  }),
);

export const calendars = [daytime, evening, conflict];
export function openings(seed: number, base: Date) {
  const dates = getDemoDates(zone, base);
  const scenario = calendars[seed];
  const minutes = (s: string) => Number(s.slice(0, 2)) * 60 + Number(s.slice(3));
  const time = new Intl.DateTimeFormat('en-US', {
    timeZone: zone,
    hour: 'numeric',
    minute: '2-digit',
  });
  const day = new Intl.DateTimeFormat('en-US', {
    timeZone: zone,
    weekday: 'short',
    month: 'short',
    day: 'numeric',
  });
  return scenario.agentWindows.flatMap((window) => {
    const date = dates[window.dayOffset];
    // All fixture windows are daytime, after both US daylight-saving transitions.
    const offset = new Intl.DateTimeFormat('en-US', { timeZone: zone, timeZoneName: 'longOffset' })
      .formatToParts(new Date(date + 'T18:00:00Z'))
      .find((p) => p.type === 'timeZoneName')!
      .value.slice(3);
    const slots = [];
    for (let i = minutes(window.start); i + 30 <= minutes(window.end); i += 30) {
      if (
        !scenario.propertyWindows.some(
          (w) =>
            w.dayOffset === window.dayOffset && minutes(w.start) <= i && minutes(w.end) >= i + 30,
        )
      )
        continue;
      const startsAt =
        date +
        'T' +
        String(Math.floor(i / 60)).padStart(2, '0') +
        ':' +
        String(i % 60).padStart(2, '0') +
        ':00' +
        offset;
      const start = new Date(startsAt);
      const end = new Date(start.getTime() + 1800000);
      slots.push({
        id: 't' + start.getTime(),
        startsAt,
        endsAt: end.toISOString(),
        label: day.format(start) + ' · ' + time.format(start) + ' to ' + time.format(end) + ' CT',
      });
    }
    return slots;
  });
}
