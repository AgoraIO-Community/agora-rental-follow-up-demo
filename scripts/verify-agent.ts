import { run, snapshot, start } from '../lib/home-session';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import {
  ConversationPanel,
  type ConversationPanelProps,
} from '../components/agent-ui/conversation-panel';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { Agent } from 'agora-agents';
import { NextRequest } from 'next/server';
import { getScenarioTools } from '../lib/agent-tools';
import { getScenarioConfig, getScenarioPrompt } from '../lib/agent-config';
import { getScenarioPresentation } from '../lib/presentation';

function verifyTranscript() {
  const render = (
    messages: ConversationPanelProps['messages'],
    voiceState: ConversationPanelProps['voiceState']
  ) =>
    renderToStaticMarkup(
      createElement(ConversationPanel, {
        id: 'transcript-test',
        name: getScenarioPresentation().name,
        messages,
        voiceState,
        pending: false,
      })
    );
  for (const state of ['connecting', 'ready', 'ended'] as const) {
    assert.doesNotMatch(
      render([], state),
      /data-slot="message"/,
      `Empty ${state} transcript rendered a speaker message`
    );
  }
  const messages: ConversationPanelProps['messages'] = [
    { id: '1', role: 'agent', text: 'What dates are you considering?' },
    { id: '2', role: 'user', text: 'Friday for two nights.' },
  ];
  const transcript = render(messages, 'listening');
  assert.equal(transcript.split('data-slot="message"').length - 1, messages.length);
  for (const message of messages) assert.ok(transcript.includes(message.text));

  const saved = 'One home:- **214 Linden Row**Price: $1,465,000Bedrooms: 3Bathrooms: 2';
  const times = 'Tours:1. **Friday** at 2:00 PM PT2. **Friday** at 2:30 PM PTWould you like one?';
  const facts = 'Beds: 1. Baths: 2. Price: $1.5 million. Tour at 2:30. Interested?';
  const formatted = render(
    [
      { id: '3', role: 'agent', text: saved },
      { id: '4', role: 'agent', text: times },
      { id: '5', role: 'agent', text: facts },
      { id: '6', role: 'user', text: '**Friday** at 2:30.' },
      { id: '7', role: 'agent', text: 'Times:- **Fri** at 3 PM PT- **Sun** at 4 PM PT' },
      { id: '8', role: 'agent', text: '3 bedrooms,2 baths and 1,580 square feet.' },
      { id: '9', role: 'agent', text: 'Times:1. **10 AM PT**2. **3 PM PT**Which time?' },
      { id: '11', role: 'agent', text: 'Bay City:- Price: $1,203,450- Bedrooms: 2\n- *Baths:* 1.5' },
      { id: '12', role: 'agent', text: 'May 7th:1. 3:00 PM ET2. 3:30 PM ET', streaming: true },
      { id: '13', role: 'agent', text: '1. **36-18 Rose Ave**\n2. *12 Oak Way*' },
      { id: '10', role: 'agent', text: 'Details:**Address:** Santa Clara**Date:** Dec 18**Time:** 10 AM' },
    ],
    'ended'
  );
  assert.ok(
    formatted.includes('One home:\n214 Linden Row\nPrice: $1,465,000\nBedrooms: 3\nBathrooms: 2')
  );
  assert.ok(
    formatted.includes('Tours:\nFriday at 2:00 PM PT\nFriday at 2:30 PM PT. Would you like one?')
  );
  assert.ok(formatted.includes(facts));
  assert.ok(formatted.includes('Bay City:\nPrice: $1,203,450\nBedrooms: 2\nBaths: 1.5'));
  assert.ok(formatted.includes('May 7th:\n3:00 PM ET\n3:30 PM ET'));
  assert.ok(formatted.includes('36-18 Rose Ave\n12 Oak Way'));
  assert.ok(formatted.includes('**Friday** at 2:30.'));
  assert.ok(formatted.includes('Times:\nFri at 3 PM PT\nSun at 4 PM PT'));
  assert.ok(formatted.includes('3 bedrooms, 2 baths and 1,580 square feet.'));
  assert.ok(formatted.includes('Times:\n10 AM PT\n3 PM PT. Which time?'));
  assert.ok(formatted.includes('Details:\nAddress: Santa Clara\nDate: Dec 18\nTime: 10 AM'));
}

async function main() {
  delete process.env.AGENT_TOOL_SERVER_URL;
  delete process.env.REDIS_URL;
  delete process.env.VERCEL_ENV;
  delete process.env.VERCEL;
  verifyTranscript();
  const config = getScenarioConfig();
  assert.equal(getScenarioPresentation().id, config.id);
  assert.deepEqual(getScenarioTools(), []);
  assert.match(getScenarioPrompt(), /Tools are offline/);
  assert.match(getScenarioPrompt(), /Speak plain text only/);
  assert.match(getScenarioPrompt(undefined, new Date(), {}), /spokenSummary/);
  const landing = fs.readFileSync('components/LandingPage.tsx', 'utf8');
  assert.doesNotMatch(
    landing,
    /api\/scenarios|shopping_session_id|event_session_id|followUpApi|useShopping|useFollowUps/
  );

  process.env.NEXT_PUBLIC_AGORA_APP_ID = '0123456789abcdef0123456789abcdef';
  process.env.NEXT_AGORA_APP_CERTIFICATE = 'fedcba9876543210fedcba9876543210';
  const { POST } = await import('../app/api/invite-agent/route');
  const originalCreate = Agent.prototype.createSession;
  const originalOrigin = process.env.TOP_TEN_SCENARIO_TOOL_BASE_URL;
  let captured: Agent | null = null;
  let sessionOptions: unknown;
  let starts = 0;
  Agent.prototype.createSession = function (this: Agent, options: unknown) {
    captured = this;
    sessionOptions = options;
    return {
      start: async () => {
        starts += 1;
        return 'conversation-only-agent';
      },
    };
  } as unknown as typeof Agent.prototype.createSession;
  try {
    for (const origin of [undefined, 'https://legacy-tools.example.test']) {
      if (origin) process.env.TOP_TEN_SCENARIO_TOOL_BASE_URL = origin;
      else delete process.env.TOP_TEN_SCENARIO_TOOL_BASE_URL;
      const response = await POST(
        new NextRequest('http://localhost/api/invite-agent', {
          method: 'POST',
          body: JSON.stringify({ requester_id: 'voice-user', channel_name: 'voice-only-channel' }),
        })
      );
      const result = await response.json();
      assert.equal(
        response.status,
        200,
        'A voice conversation must start without a business session: ' + JSON.stringify(result)
      );
      assert.equal(result.agent_id, 'conversation-only-agent');
      const actual = captured as unknown as Agent;
      assert.equal(actual.advancedFeatures?.enable_rtm, true);
      assert.equal(actual.advancedFeatures?.enable_tools, false);
      assert.deepEqual(actual.llm?.tools ?? [], []);
      assert.deepEqual((sessionOptions as { remoteUids: string[] }).remoteUids, ['voice-user']);
      assert.equal(actual.instructions, getScenarioPrompt(config.id));
    }
    const offline = start();
    const offlineResponse = await POST(
      new NextRequest('http://localhost/api/invite-agent', {
        method: 'POST',
        body: JSON.stringify({
          homeKey: offline.key,
          requester_id: 'voice-user',
          channel_name: 'offline',
        }),
      })
    );
    assert.equal(offlineResponse.status, 200);
    const advice = captured as unknown as Agent;
    assert.equal(advice.advancedFeatures?.enable_tools, false);
    assert.doesNotMatch(String(advice.instructions), /FindHomes|ReadBoard/);
    assert.match(String(advice.greeting), /general tips/i);

    process.env.AGENT_TOOL_SERVER_URL = 'https://demo.example.org';
    const { key } = start();
    const response = await POST(
      new NextRequest('http://localhost/api/invite-agent', {
        method: 'POST',
        body: JSON.stringify({ homeKey: key, requester_id: 'voice-user', channel_name: 'channel' }),
      })
    );
    assert.equal(response.status, 200);
    const actual = captured as unknown as Agent;
    assert.equal(actual.advancedFeatures?.enable_tools, true);
    const tools = actual.llm?.tools ?? [];
    const parameters = (name: string) =>
      tools.find((tool) => tool.function.name === name)?.function.parameters;
    assert.deepEqual(parameters('ChangeViewing')?.required, ['receipt', 'slot', 'revision']);
    assert.deepEqual(parameters('CancelViewing')?.required, ['receipt', 'revision']);
    assert.deepEqual(parameters('ConfirmViewing')?.required, []);
    assert.equal(tools.length, 13);
    assert.match(String(actual.instructions), /FindHomes/);
    assert.match(String(actual.instructions), /"revision":0/);
    assert.doesNotMatch(String(actual.instructions), /214 Linden Row|"results":/);

    const source = start();
    await run(source.session, { action: 'save', id: 'h1', revision: source.session.board.revision });
    const follow = start(snapshot(source.session));
    const isolated = start();
    assert.equal(follow.session.board.saved.length, 1);
    assert.equal(isolated.session.board.saved.length, 0);
    const followResponse = await POST(
      new NextRequest('http://localhost/api/invite-agent', {
        method: 'POST',
        body: JSON.stringify({ homeKey: follow.key, requester_id: 'voice-user', channel_name: 'follow-up' }),
      })
    );
    assert.equal(followResponse.status, 200);
    const followAgent = captured as unknown as Agent;
    assert.match(String(followAgent.greeting), /You saved 1 home/);
    assert.match(String(followAgent.instructions), /"saved":\[\{"listingId":"h1","address":"214 Linden Row"\}\]/);

    const expiring = start();
    expiring.session.expires = Date.now() + 10 * 60000;
    const rejected = await POST(
      new NextRequest('http://localhost/api/invite-agent', {
        method: 'POST',
        body: JSON.stringify({
          homeKey: expiring.key,
          requester_id: 'voice-user',
          channel_name: 'expiring',
        }),
      })
    );
    assert.equal(rejected.status, 410);
    assert.equal(expiring.session.voice, undefined);
    assert.equal(starts, 5);
  } finally {
    Agent.prototype.createSession = originalCreate;
    if (originalOrigin === undefined) delete process.env.TOP_TEN_SCENARIO_TOOL_BASE_URL;
    else process.env.TOP_TEN_SCENARIO_TOOL_BASE_URL = originalOrigin;
  }
  console.log('Offline and tool-enabled startup passed: ' + config.id);
}
main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
