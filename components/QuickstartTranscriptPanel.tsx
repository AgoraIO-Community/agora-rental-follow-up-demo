'use client';

import { ChevronDown, ChevronUp, MessageSquareText } from 'lucide-react';
import { ConversationPanel, highlightAddress } from './agent-ui/conversation-panel';
import type { VoiceState } from './status';
import { getScenarioPresentation } from '@/lib/presentation';

type TranscriptMessage = {
  turn_id?: string | number;
  uid: number;
  text?: string;
  createdAt?: number;
};
type Props = {
  messageList: TranscriptMessage[];
  currentInProgressMessage: TranscriptMessage | null;
  agentUID: string;
  state?: VoiceState;
  hidden?: boolean;
  discussedAddress?: string;
  onToggle: () => void;
};

export function QuickstartTranscriptPanel({
  messageList,
  currentInProgressMessage,
  agentUID,
  state = 'ready',
  hidden,
  discussedAddress,
  onToggle,
}: Props) {
  const messages = currentInProgressMessage
    ? [...messageList, currentInProgressMessage]
    : messageList;
  const latest = messages.findLast((message) => String(message.uid) === agentUID);
  return (
    <>
      <button
        className="hm-toggle"
        onClick={onToggle}
        aria-expanded={!hidden}
        aria-controls="scenario-transcript"
      >
        <MessageSquareText />
        Live transcript{hidden ? <ChevronDown /> : <ChevronUp />}
      </button>
      {hidden && (
        <button className="hm-preview" aria-label="Expand transcript" onClick={onToggle}>
          {latest?.text ? highlightAddress(latest.text, discussedAddress) : 'Show conversation'}
        </button>
      )}
      <ConversationPanel
        discussedAddress={discussedAddress}
        id="scenario-transcript"
        name={getScenarioPresentation().name}
        pending={!!currentInProgressMessage}
        voiceState={state}
        hidden={hidden}
        className="demo-conversation"
        messages={messages.map((message) => ({
          id: `${message.uid}-${message.turn_id ?? message.createdAt ?? 'current'}`,
          role: String(message.uid) === agentUID ? 'agent' : 'user',
          text: message.text?.trim() || '…',
          createdAt: message.createdAt,
          streaming: message === currentInProgressMessage,
        }))}
      />
    </>
  );
}
