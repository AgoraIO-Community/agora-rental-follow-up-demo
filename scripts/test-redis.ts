// Use a disposable loopback Redis. No Agora or property provider calls leave this test.
import assert from 'node:assert/strict';
import { fork } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { once } from 'node:events';
import { setTimeout as delay } from 'node:timers/promises';
import { NextRequest } from 'next/server';

type Command = Record<string, unknown>;
const url = process.env.TEST_REDIS_URL || 'redis://127.0.0.1:6379';
assert.match(url, /^redis:\/\/(127\.0\.0\.1|localhost):\d+$/);
Object.assign(process.env, {
  REDIS_URL: url,
  VERCEL_ENV: process.env.TEST_SCOPE || 'test-' + randomUUID(),
  NEXT_PUBLIC_AGORA_APP_ID: '0123456789abcdef0123456789abcdef',
  NEXT_AGORA_APP_CERTIFICATE: 'fedcba9876543210fedcba9876543210',
  AGENT_TOOL_SERVER_URL: 'https://example.invalid',
  REPLIERS_API_KEY: '',
});

async function main() {
  const { POST } = await import('../app/api/homes/route');
  const { POST: invite } = await import('../app/api/invite-agent/route');
  const { homeRedis } = await import('../lib/home-redis');
  let token = '';
  globalThis.fetch = async (input, init) => {
    if (String(input instanceof Request ? input.url : input).endsWith('/sessions/ephemeral')) {
      const tools = JSON.parse(String(init?.body)).agent.pipeline.llm.tools;
      token = tools[0].server.headers.Authorization;
      return Response.json({ agent_session_id: 'test-agent', status: 'running' }, { status: 201 });
    }
    assert.match(String(input), /\/rtm\/v2\/publish\//);
    return Response.json({ errorCode: 200 });
  };
  async function execute({ authorization, ...body }: Command) {
    const request = new NextRequest('http://localhost/api/homes', {
      method: 'POST',
      headers: authorization
        ? { authorization: String(authorization) }
        : { 'x-home-demo': 'browser' },
      body: JSON.stringify(body),
    });
    const response = await (body.action === 'invite' ? invite : POST)(request);
    return { status: response.status, data: await response.json(), token };
  }
  if (process.send) {
    process.on('message', async (body: Command) => process.send!(await execute(body)));
    process.send('ready');
    return;
  }

  const peer = fork(process.argv[1], [], {
    env: { ...process.env, TEST_SCOPE: process.env.VERCEL_ENV },
  });
  async function remote(body: Command): ReturnType<typeof execute> {
    const result = once(peer, 'message', { signal: AbortSignal.timeout(8000) });
    peer.send(body);
    return (await result)[0];
  }
  let key = '';
  try {
    await once(peer, 'message', { signal: AbortSignal.timeout(8000) });
    delete process.env.REDIS_URL;
    assert.equal((await execute({ action: 'start' })).status, 503);
    process.env.REDIS_URL = url;
    const opened = await execute({ action: 'start' });
    assert.equal(opened.status, 200, 'Start local Redis before running this test.');
    key = opened.data.key;
    const join = { action: 'invite', homeKey: key, channel_name: 'room', requester_id: '42' };
    const agent = await remote(join);
    assert.equal(agent.status, 200);
    const authorization = agent.token;
    assert.ok(authorization.startsWith('Bearer '));
    assert.equal((await execute({ action: 'read', authorization })).status, 200);
    const writes = await Promise.all([
      execute({ key, action: 'save', id: 'h1', revision: 0 }),
      remote({ key, action: 'save', id: 'h2', revision: 0 }),
    ]);
    assert.deepEqual(writes.map((r) => r.status).sort(), [200, 409]);
    const times = await remote({ key, action: 'times', id: 'h1', revision: 1 });
    const slot = times.data.board.slots[0].id;
    await execute({ key, action: 'selectTime', id: 'h1', slot, revision: 2 });
    const booking = { action: 'book', id: 'h1', slot, revision: 3, confirmed: true, authorization };
    assert.equal((await remote(booking)).data.ok, false);
    const turn = { key, action: 'viewingTurn', channel: 'room', revision: 3 };
    await execute({ ...turn, signal: 'recap' });
    const pending = remote(booking);
    await delay(150);
    assert.equal((await execute({ ...turn, signal: 'accepted' })).status, 200);
    assert.equal((await pending).data.ok, true);
    assert.equal((await execute(booking)).data.board.visits.length, 1);
    const saved = await execute({ key, action: 'finish' });
    assert.equal((await remote({ action: 'read', authorization })).status, 401);
    const resumed = await remote({ action: 'start', saved: saved.data.saved });
    assert.equal(resumed.data.board.visits[0].slot.id, slot);
    assert.equal(resumed.data.board.saved.length, 1);
    await execute({ action: 'close', key: resumed.data.key });
    await remote({ key, action: 'close' });
    assert.equal((await execute({ key, action: 'read' })).status, 401);
    assert.equal((await execute(join)).status, 410);
    console.log(
      'Redis two-process invite, conflict, confirmation, retry, resume and close passed.',
    );
  } finally {
    peer.kill();
    if (key) await execute({ key, action: 'close' });
    homeRedis()?.disconnect();
  }
}
void main();
