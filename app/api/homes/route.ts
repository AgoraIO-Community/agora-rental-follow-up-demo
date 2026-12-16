import { NextRequest, NextResponse } from 'next/server';
import {
  start,
  sessionFor,
  close,
  run,
  context,
  finish,
  searchSummary,
  recordViewingTurn,
} from '@/lib/home-session';
import { publishBoard } from '@/lib/home-rtm';
import { SearchBusyError } from '@/lib/repliers';

export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => null);
  const auth = req.headers.get('authorization');
  const browser = !auth && req.headers.get('x-home-demo') === 'browser';
  const respond = (data: unknown, status = 200) => NextResponse.json(data, { status });
  if (!body || typeof body.action !== 'string') return respond({ error: 'Invalid command.' }, 400);
  if (browser && body.action === 'start') {
    try {
      const { key, session } = start(body.saved);
      return respond({
        key,
        board: session.board,
        follow: session.follow,
        expires: session.expires,
        tools: Boolean(process.env.AGENT_TOOL_SERVER_URL),
      });
    } catch {
      return respond({ error: 'Could not open this search. Reset to start again.' }, 400);
    }
  }
  const match = auth?.match(/^Bearer ([a-f0-9-]+)\.([a-f0-9-]+)$/);
  const key = browser ? body.key : match?.[1];
  const session = key && sessionFor(key);
  if (
    !session ||
    (!browser && (!match || session.voice !== match[2] || (session.voiceUntil ?? 0) <= Date.now()))
  )
    return respond({ error: 'Session expired. Start a new search.' }, 401);
  if (browser && body.action === 'close') {
    close(key);
    return respond({ ok: true });
  }
  if (browser && body.action === 'viewingTurn') {
    const ok = recordViewingTurn(session, body.channel, body.revision, body.signal);
    return respond({ ok }, ok ? 200 : 409);
  }
  if (browser && body.action === 'finish') {
    const saved = finish(session);
    return respond({ board: session.board, saved });
  }
  try {
    const result = await run(session, body, browser ? 'browser' : 'voice');
    if (browser) return respond({ board: session.board });
    const delivered =
      body.action !== 'read' && session.channel ? await publishBoard(session.channel) : undefined;
    if (result === 'confirmation_required') {
      return respond({
        ok: false,
        delivered,
        error: 'Confirmation required. No change made. Read the pending address, date, time and zone aloud, ask for confirmation, then STOP. Wait for a new yes before retrying.',
        board: context(session.board),
      });
    }
    return respond({
      ok: true,
      delivered,
      board: body.action === 'search' ? searchSummary(session.board) : context(session.board),
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Please retry.';
    return respond(
      {
        ok: false,
        error: message,
        retryAfterMs: error instanceof SearchBusyError ? error.retryAfterMs : undefined,
        board: browser ? session.board : context(session.board),
      },
      browser ? 409 : 200,
    );
  }
}
