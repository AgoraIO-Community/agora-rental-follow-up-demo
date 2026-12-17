import type { Home } from './homes';
import { getDemoDates } from './prompt-context';
import conflict from './viewing-scenarios/conflict.json';
import daytime from './viewing-scenarios/weekday.json';
import evening from './viewing-scenarios/evening.json';

const examples: [string, string, number, number, number, number, string][] = [
  ['214 Linden Row', 'Santa Clara', 1465000, 3, 2, 1580, 'Vaulted living room and a shaded porch'],
  ['68 Fern Terrace', 'San Jose', 1085000, 2, 2, 1270, 'Single level with a fenced patio'],
  [
    '512 Cypress Walk',
    'Sunnyvale',
    1535000,
    3,
    2.5,
    1820,
    'Townhome with a roof deck and home office',
  ],
  [
    '723 Sol Court',
    'Palo Alto',
    3125000,
    4,
    3,
    2380,
    'Courtyard, covered terrace and two-car garage',
  ],
  ['42 Laurel Way', 'Santa Clara', 1249000, 2, 1, 1090, 'Covered porch and detached studio'],
  ['118 Willow Bend', 'San Jose', 1389000, 3, 2, 1690, 'Open kitchen with a garden terrace'],
  [
    '96 Painted Lane',
    'San Francisco',
    1875000,
    3,
    2,
    1650,
    'Victorian with bay windows and a rear garden',
  ],
  ['802 Bay Vista', 'San Francisco', 925000, 2, 1, 980, 'Elevator condo with a private balcony'],
  ['27 Alta Steps', 'San Francisco', 1495000, 3, 2, 1430, 'Upper flat with a shared courtyard'],
  ['311 Redwood Way', 'Palo Alto', 2375000, 3, 2, 1560, 'Single level with an interior atrium'],
  ['640 Apricot Court', 'Sunnyvale', 1890000, 4, 2, 1940, 'Renovated ranch with a sunroom'],
  [
    '91 Orchard Place',
    'Sunnyvale',
    1195000,
    2,
    2,
    1310,
    'End-unit townhome with an attached garage',
  ],
  [
    '32 Garden Stoop',
    'New York City',
    1625000,
    3,
    2,
    1570,
    'Brooklyn brownstone duplex with a back patio',
  ],
  [
    '218 Pier View',
    'New York City',
    795000,
    1,
    1,
    735,
    'Elevator condo with a shared roof terrace',
  ],
  ['56 Park Mews', 'New York City', 1250000, 2, 2, 1150, 'Townhouse apartment with tall windows'],
  ['75 River Court', 'Hoboken', 735000, 2, 1, 1080, 'Brick walk-up with exposed beams'],
  [
    '390 Harbor Walk',
    'Jersey City',
    895000,
    3,
    2,
    1390,
    'Waterfront condo with a balcony and elevator',
  ],
  ['19 Maple Grove', 'Montclair', 975000, 4, 3, 2270, 'Colonial with a lawn and covered porch'],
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
export function openings(seed: number, base: Date, zone = 'America/Los_Angeles') {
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
        label:
          day.format(start) +
          ' · ' +
          time.format(start) +
          ' to ' +
          time.format(end) +
          (zone === 'America/New_York' ? ' ET' : ' PT'),
      });
    }
    return slots;
  });
}
