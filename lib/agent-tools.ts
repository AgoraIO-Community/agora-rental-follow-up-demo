import { markets } from './markets';
import type { LlmTool } from 'agora-agents';

export function getScenarioTools(key?: string, voice?: string): LlmTool[] {
  const origin = process.env.AGENT_TOOL_SERVER_URL?.trim();
  if (!origin || !voice || !key) return [];
  const url = new URL(origin);
  if (url.protocol !== 'https:' || url.origin + '/' !== url.href)
    throw Error('Set AGENT_TOOL_SERVER_URL to a public HTTPS origin.');
  function tool(name: string, action: string, description: string, fields: string[]): LlmTool {
    const properties = Object.fromEntries(
      fields.map((field) => [
        field,
        {
          ...(field === 'locations'
            ? {
                description:
                  'All places from the latest request in ONE string. Example: "San Jose, Santa Clara". Never split a multi-city request into separate calls.',
              }
            : {}),
          type: ['revision', 'beds', 'maxPrice'].includes(field)
            ? 'integer'
            : field === 'confirmed'
              ? 'boolean'
              : 'string',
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
      'Read latest filters, selection, results, saved homes, visits and revision.',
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
      'Reserve a simulated tour after explicit confirmation. Use home id and exact slot id.',
      ['id', 'slot', 'confirmed', 'revision'],
    ),
    tool(
      'ChangeViewing',
      'change',
      'Move a confirmed simulated tour after explicit confirmation using receipt id and new slot.',
      ['receipt', 'id', 'slot', 'confirmed', 'revision'],
    ),
    tool(
      'CancelViewing',
      'cancel',
      'Cancel an existing simulated viewing after explicit confirmation.',
      ['receipt', 'confirmed', 'revision'],
    ),
  ];
}
