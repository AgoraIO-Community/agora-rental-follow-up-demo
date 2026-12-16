export type Home = {
  id: string;
  address: string;
  area: string;
  price: number;
  beds: number;
  baths: number;
  sqft: number | null;
  photo: number | string;
  feature: string;
};
export type Filters = { area: string; maxPrice: number; beds: number };
export type Slot = { id: string; label: string; startsAt: string; endsAt: string };
export type Visit = { id: string; home: Home; slot: Slot };
export type Board = {
  revision: number;
  filters: Filters;
  results: Home[];
  saved: Home[];
  focus: Home[];
  panel: 'results' | 'detail' | 'compare' | 'saved' | 'times' | 'receipt';
  visits: Visit[];
  slots: Slot[];
  searched: boolean;
  source: string;
};
export const initialFilters = { area: 'Austin', maxPrice: 0, beds: 0 };
export const dollars = (value: number) => '$' + value.toLocaleString('en-US');
export const publisher = 'riley-homes';
