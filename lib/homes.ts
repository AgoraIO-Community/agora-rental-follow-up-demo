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
export type PendingViewing = {
  action: 'book' | 'change' | 'cancel';
  id: string;
  slot: Slot;
  receipt?: string;
};
export type Board = {
  revision: number;
  dirty?: boolean;
  comparisonStart?: string;
  pendingViewing?: PendingViewing;
  filters: Filters;
  results: Home[];
  saved: Home[];
  focus: Home[];
  panel: 'results' | 'detail' | 'compare' | 'saved' | 'times' | 'receipt';
  visits: Visit[];
  slots: Slot[];
  suggestions?: Filters[];
  searched: boolean;
  source: string;
};
export const initialFilters = { area: 'Bay Area', maxPrice: 0, beds: 0 };
export const dollars = (value: number) => '$' + value.toLocaleString('en-US');
export const publisher = 'riley-homes';
// Allow a ten-minute call and a minute to finish saving it.
export const callWindowMs = 11 * 60000;
