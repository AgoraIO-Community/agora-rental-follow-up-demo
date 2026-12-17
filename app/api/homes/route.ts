import { NextRequest, NextResponse } from 'next/server';
import { run, context, finish, searchSummary, recordViewingTurn } from '@/lib/home-session';
import { openHome, closeHome, updateHome } from '@/lib/home-store';
import { StoreUnavailable } from '@/lib/home-redis';
import { toolOrigin } from '@/lib/agent-tools';
import type { Board } from '@/lib/homes';
import { publishBoard } from '@/lib/home-rtm';
import { SearchBusyError } from '@/lib/repliers';

const respond = (data: unknown, status = 200) => NextResponse.json(data, { status });
const expired = () => respond({ error: 'Session expired. Start a new search.' }, 401);

export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => null);
  const auth = req.headers.get('authorization');
  const browser = !auth && req.headers.get('x-home-demo') === 'browser';
  if (!body || typeof body.action !== 'string') return respond({ error: 'Invalid command.' }, 400);
  let board: Board | undefined;
  try {
    if (browser && body.action === 'start') {
      const { key, session } = await openHome(body.saved);
      return respond({
        key,
        board: session.board,
        follow: session.follow,
        expires: session.expires,
        tools: Boolean(toolOrigin()),
      });
    }
    const match = auth?.match(/^Bearer ([a-f0-9-]+)\.([a-f0-9-]+)$/);
    const key = browser ? body.key : match?.[1];
    if (typeof key !== 'string' || !/^[a-f0-9-]{36}$/.test(key)) return expired();
    if (browser && body.action === 'close') {
      await closeHome(key);
      return respond({ ok: true });
    }

    const result = await updateHome(key, async (session, waitForReply) => {
      if (
        !browser &&
        (!match || session.voice !== match[2] || (session.voiceUntil ?? 0) <= Date.now())
      )
        return expired();
      board = session.board;
      if (browser && body.action === 'viewingTurn') {
        const ok = recordViewingTurn(session, body.channel, body.revision, body.signal, body.replyId);
        return respond({ ok }, ok ? 200 : 409);
      }
      if (browser && body.action === 'finish') {
        const saved = finish(session);
        return respond({ board, saved });
      }
      const outcome = await run(session, body, browser ? 'browser' : 'voice', waitForReply);
      if (browser) return respond({ board });
      return { outcome, channel: session.channel, board };
    });
    if (!result) return expired();
    if (result instanceof NextResponse) return result;
    const delivered =
      body.action !== 'read' && result.channel ? await publishBoard(result.channel) : undefined;
    if (result.outcome === 'confirmation_required') {
      const preparing = body.action !== 'confirmViewing' && body.confirmed === undefined;
      return respond({
        ok: false,
        prepared: true,
        status: 'confirmation_required',
        delivered,
        error: preparing ? undefined : 'Confirmation required. No change made.',
        next: 'Nothing has been booked, moved or cancelled yet. Ask ONLY: "Should I [book/reschedule/cancel] the simulated tour at [address] on [date] from [start] to [end] [zone]?" Then wait for a separate yes.',
        board: context(result.board),
      });
    }
    return respond({
      ok: true,
      delivered,
      board: body.action === 'search' ? searchSummary(result.board) : context(result.board),
    });
  } catch (error) {
    if (error instanceof StoreUnavailable) return respond({ ok: false, error: error.message }, 503);
    if (!board) return respond({ error: 'Could not open this search. Reset to start again.' }, 400);
    const message = error instanceof Error ? error.message : 'Please retry.';
    return respond(
      {
        ok: false,
        error: message,
        retryAfterMs: error instanceof SearchBusyError ? error.retryAfterMs : undefined,
        board: browser ? board : context(board),
      },
      browser ? 409 : 200,
    );
  }
}
