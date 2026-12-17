'use client';

import { useState, type ReactNode } from 'react';
import { AgentSignal } from './AgentSignal';
import { SIGNAL_COPY, type AgentSignalSnapshot } from '@/lib/agent-signal';
import type { InspectionSnapshot } from '@/lib/inspection';
import type { ScenarioPresentation } from '@/lib/presentation';

export function ConversationWorkspace({
  children,
  activity,
  scenario,
  inspection,
  follow,
  active,
}: {
  children: ReactNode;
  activity: AgentSignalSnapshot;
  scenario: ScenarioPresentation;
  inspection: InspectionSnapshot;
  follow: boolean;
  active: boolean;
}) {
  const [paused, setPaused] = useState(false);
  const ended = inspection.lifecycle === 'ended';
  const muted = active && inspection.microphoneState === 'muted';
  const label = muted
    ? 'Microphone muted'
    : active
    ? SIGNAL_COPY[activity.state].title
    : follow
    ? 'Follow-up'
    : 'Voice assistant';
  return (
    <main
      id="main-content"
      aria-label={scenario.name}
      className="hm-riley"
      data-live={active}
      data-ended={ended}
    >
      <div className="hm-sky">
        <div className="hm-agent">
          <button
            className="hm-orb"
            aria-label={paused ? 'Resume Agent animation' : 'Pause Agent animation'}
            aria-pressed={paused}
            onClick={() => setPaused(!paused)}
          >
            <AgentSignal activity={activity} paused={paused} />
          </button>
          <div>
            <strong>Riley</strong>
            <p role="status">{ended ? 'Session ended' : label}</p>
          </div>
        </div>
      </div>
      {children}
    </main>
  );
}
