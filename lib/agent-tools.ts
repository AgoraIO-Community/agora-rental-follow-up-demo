import { markets } from './markets';
import type { LlmTool } from 'agora-agents';

const fieldDescriptions: Record<string, string> = {
  locations: 'All places from the latest request in ONE string. Example: "San Jose, Santa Clara". Never split a multi-city request into separate calls.',
  id: 'Listing ID from the board, for example h1.',
  receipt: 'Exact receipt from the matching entry in board.visits. Copy its receipt value, never the street address.',
  slot: 'Exact id of the chosen opening from board.slots.',
  revision: 'Latest board.revision returned by the tools.',
};

export function toolOrigin() {
  const configured = process.env.AGENT_TOOL_SERVER_URL?.trim();
  if (configured) return configured;
  if (process.env.VERCEL_ENV === 'preview' && process.env.VERCEL_URL)
    return 'https://' + process.env.VERCEL_URL;
}

export function getScenarioTools(key?: string, voice?: string): LlmTool[] {
  const origin = toolOrigin();
  if (!origin || !voice || !key) return [];
  const url = new URL(origin);
  if (url.protocol !== 'https:' || url.origin + '/' !== url.href)
    throw Error('Set AGENT_TOOL_SERVER_URL to a public HTTPS origin.');
  function tool(name: string, action: string, description: string, fields: string[]): LlmTool {
    const properties = Object.fromEntries(
      fields.map((field) => [
        field,
        {
          description: fieldDescriptions[field],
          type: ['revision', 'beds', 'maxPrice'].includes(field) ? 'integer' : 'string',
        },
      ]),
    );
    return {
      type: 'function',
      function: {
        name,
        description,
        parameters: { type: 'object', properties, required: fields, additionalProperties: false },
      },
      server: {
        url: url.origin + '/api/homes',
        method: 'POST',
        timeout_ms: 8000,
        headers: {
          Authorization: 'Bearer ' + key + '.' + voice,
          'Content-Type': 'application/json',
        },
        body: {
          action,
          ...Object.fromEntries(
            fields.map((field) => [
              field === 'locations' ? 'area' : field,
              '{{args.' + field + '}}',
            ]),
          ),
        },
      },
    };
  }
  return [
    tool(
      'ReadBoard',
      'read',
      'Read current filters, results, selection, comparisonStart, pendingViewing, saved homes, visits and revision. A pending choice is not consent.',
      [],
    ),
    tool(
      'FindHomes',
      'search',
      'Call once per request for ALL locations joined with commas, including cities connected by OR. Choices: ' +
        markets.join(', ') +
        '. Whole USD ceiling and minimum beds. Zero removes a constraint. Keep previous constraints on location changes.',
      ['locations', 'maxPrice', 'beds', 'revision'],
    ),
    tool('OpenHome', 'detail', 'Show one home by listing id.', ['id', 'revision']),
    tool('CompareHomes', 'compare', 'Show two or three listing ids separated by commas.', [
      'ids',
      'revision',
    ]),
    tool('SaveHome', 'save', 'Save a listing to favorites.', ['id', 'revision']),
    tool('RemoveHome', 'remove', 'Remove a favorite.', ['id', 'revision']),
    tool('ShowFavorites', 'saved', 'Show the saved list.', ['revision']),
    tool('ShowResults', 'results', 'Redisplay the search results.', ['revision']),
    tool('ViewingTimes', 'times', 'Get shared future openings for a home id and display them.', [
      'id',
      'revision',
    ]),
    tool(
      'BookViewing',
      'book',
      'Prepare a new tour immediately when the shopper picks a time, including a relative choice. Display the draft before reading it back.',
      ['id', 'slot', 'revision'],
    ),
    tool(
      'ChangeViewing',
      'change',
      'Prepare a reschedule before speaking. Match the existing tour in board.visits and choose a new opening from ViewingTimes.',
      ['receipt', 'slot', 'revision'],
    ),
    tool(
      'CancelViewing',
      'cancel',
      'First step for any request to cancel a tour. Use the receipt from the latest visits to show the cancellation draft before reading it back.',
      ['receipt', 'revision'],
    ),
    tool(
      'ConfirmViewing',
      'confirmViewing',
      'Commit the current pending tour, reschedule or cancellation only after reading back that draft and hearing a separate explicit yes.',
      [],
    ),
  ];
}
