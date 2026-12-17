import type { Board } from './homes';
import type { InspectionMessage } from './inspection';

export type ViewingSignal = 'recap' | 'accepted' | 'clear';

const actions = {
  book: /\b(book|booking|schedule|reserve|confirm)\b/,
  change: /\b(move|moving|change|changing|reschedule|rescheduling)\b/,
  cancel: /\b(cancel|canceling|cancelling|cancellation)\b/,
};

// Classify only completed turns in the browser. The server receives no transcript.
export function viewingSignal(board: Board, message: InspectionMessage): ViewingSignal | undefined {
  const draft = board.pendingViewing;
  if (!draft || message.streaming) return;
  const text = message.text
    .toLowerCase()
    .replace(/[*.,!?]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (message.role === 'user') {
    const yes = /^(?:yes|yeah|yep|correct|absolutely|sure|i confirm|confirmed)(?: please)?$/;
    const command =
      /^(?:yes |yeah |yep )?(?:please )?(?:i )?(confirm|book|schedule|reschedule|move|cancel|go ahead)(?: (?:it|that|this|the|my|simulated|tour|viewing|appointment|change|booking|cancellation|time|please))*$/;
    const verb = command.exec(text)?.[1];
    if (yes.test(text)) return 'accepted';
    if (!verb || (verb !== 'confirm' && verb !== 'go ahead' && !actions[draft.action].test(verb)))
      return 'clear';
    if (/\bcancellation\b/.test(text) && draft.action !== 'cancel') return 'clear';
    if (/\bchange\b/.test(text) && draft.action !== 'change') return 'clear';
    return 'accepted';
  }

  const home =
    draft.action === 'cancel'
      ? board.visits.find((v) => v.id === draft.receipt)?.home
      : board.focus[0];
  if (!home || home.id !== draft.id) return 'clear';
  const [day, time] = draft.slot.label.split(' · ');
  const [, month, date] = day.replace(',', '').toLowerCase().split(' ');
  const [start, period] = time.toLowerCase().split(' ');
  const hour = start.replace(/:00$/, '');
  const zone = time.endsWith(' ET') ? /\b(et|est|edt|eastern)\b/ : /\b(pt|pst|pdt|pacific)\b/;
  const address = home.address.toLowerCase().replace(/[.,]/g, ' ').replace(/\s+/g, ' ').trim();
  const question = /\b(confirm|shall i|should i|would you like|do you want|is that correct)\b/;
  if (
    (draft.action === 'cancel' || !actions.cancel.test(text)) &&
    (draft.action !== 'book' || !actions.change.test(text)) &&
    question.test(text) &&
    actions[draft.action].test(text) &&
    text.includes(address) &&
    zone.test(text) &&
    new RegExp('\\b' + month + '[a-z]* ' + date + '(st|nd|rd|th)?\\b').test(text) &&
    new RegExp(
      '\\b' + hour + (start.endsWith(':00') ? '(:00)?' : '') + '\\s*' + period + '\\b',
    ).test(text)
  )
    return 'recap';
  return 'clear';
}
