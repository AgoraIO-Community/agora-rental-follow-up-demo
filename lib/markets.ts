// Shared by the input suggestions, model, fixture matcher and provider adapter.
const valley = ['Santa Clara', 'Palo Alto', 'Sunnyvale', 'San Jose'];
const california = ['San Francisco', ...valley];
const jersey = ['Jersey City', 'Hoboken', 'Montclair'];
const east = ['New York City', ...jersey];
export const regions: Record<string, string[]> = {
  'Bay Area': california,
  'South Bay': valley,
  'Silicon Valley': valley,
  'NY / NJ': east,
  'New Jersey': jersey,
};
export const cities = [...california, ...east];
export const markets = [...Object.keys(regions), ...cities];
const normalize = (s: string) =>
  s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\./g, '')
    .replace(/[-_]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
const aliases = new Map(markets.map((area) => [normalize(area), area]));
for (const [area, spellings] of Object.entries({
  'San Francisco': ['sf', 'san fran', 's f'],
  'Bay Area': [
    'sf bay',
    'sf bay area',
    'san francisco bay area',
    'the bay area',
    'bay',
    'california',
    'ca',
  ],
  'South Bay': ['the south bay'],
  'Silicon Valley': ['sv'],
  'San Jose': ['sj'],
  'New York City': ['nyc', 'new york', 'ny', 'n y c'],
  'New Jersey': ['nj', 'n j'],
  'NY / NJ': [
    'ny/nj',
    'ny nj',
    'new york/new jersey',
    'new york and new jersey',
    'ny and nj',
    'tri state',
  ],
}))
  for (const spelling of spellings) aliases.set(spelling, area);

export function stateFor(city: string) {
  return california.includes(city) ? 'CA' : jersey.includes(city) ? 'NJ' : 'NY';
}
export function zoneFor(city: string) {
  return east.includes(city) || city === 'NY / NJ' || city === 'New Jersey'
    ? 'America/New_York'
    : 'America/Los_Angeles';
}
export function citiesFor(area: string): string[] {
  return area
    .split(', ')
    .flatMap((name) => (Object.hasOwn(regions, name) ? regions[name] : [name]));
}
export function parseArea(value: unknown): string | undefined {
  if (typeof value !== 'string' || value.length > 180) return;
  const text = normalize(value);
  const exact = aliases.get(text);
  if (exact) return exact;
  const names: string[] = [];
  for (const piece of text.split(/\s*(?:,|\/|&|\bor\b|\band\b)\s*/)) {
    const last = names.at(-1);
    if (last && cities.includes(last) && piece === stateFor(last).toLowerCase()) continue;
    const city = aliases.get(piece.replace(/ (ca|ny|nj)$/, ''));
    if (!city) return;
    names.push(city);
  }
  return [...new Set(names.flatMap(citiesFor))].join(', ') || undefined;
}
