'use client';

import { Fragment, useLayoutEffect, useRef, type ReactNode, type RefObject } from 'react';

import { Bubble, BubbleContent } from '@/components/ui/bubble';
import {
  Message,
  MessageContent,
  MessageHeader,
} from '@/components/ui/message';
import {
  MessageScrollerProvider,
  MessageScroller,
  MessageScrollerViewport,
  MessageScrollerContent,
  MessageScrollerItem,
  MessageScrollerButton,
  useMessageScroller,
} from '@/components/ui/message-scroller';

import type { VoiceState } from '@/components/status';
import { cn } from '@/lib/utils';

export interface TranscriptMessage {
  id: string;
  role: 'user' | 'agent';
  text: string;
  createdAt?: number;
  streaming?: boolean;
}
export interface ConversationPanelProps {
  id: string;
  name: string;
  messages: TranscriptMessage[];
  pending: boolean;
  discussedAddress?: string;

  voiceState?: VoiceState;
  hidden?: boolean;
  className?: string;
  agentRun?: {
    afterMessageId: string;
    content: ReactNode;
  };
}
function TranscriptScrollRestoration({
  hidden,
  messages,
  following,
}: {
  hidden?: boolean;
  messages: TranscriptMessage[];
  following: RefObject<boolean>;
}) {
  const { scrollToEnd } = useMessageScroller();

  useLayoutEffect(() => {
    if (!hidden && following.current) {
      scrollToEnd({ behavior: 'auto' });
    }
  }, [hidden, messages, following, scrollToEnd]);

  return null;
}

export function renderAgentText(rawText: string, address?: string) {
  // Restore compacted list and field boundaries only for display, before address highlighting.
  const text = rawText
    .replace(/(^|:|\b[PE]T|\s)[ \t]*[-•][ \t]+(?=\S)/gm, '$1\n')
    .replace(/(^|\s)\*[ \t]+(?=\S)/gm, '$1\n')
    .replace(/\*+/g, '')
    .replace(/:[ \t]*1[.)][ \t]+(?=\d{1,2}:\d{2}|.*\b[PE]T[ \t]*2[.)][ \t])/g, ':\n')
    .replace(/(^|\b[PE]T)[ \t]*\d+[.)][ \t]+/gm, '$1\n')
    .replace(/[ \t]*\n+/g, '\n')
    .replace(/([A-Za-z]),(?=\d)/g, '$1, ')
    .replace(/(\S)(?:-[ \t]+)?(?=(?:Address|Date|Time|Price|Bedrooms?|Bathrooms?|Square Feet|Features?):)/g, '$1\n')
    .replace(/\b([PE]T)(?=[A-Z][a-z])/g, '$1. ')
    .trim();

  if (!address) return text;
  const at = text.toLowerCase().indexOf(address.toLowerCase());
  if (at < 0) return text;
  return (
    <>
      {text.slice(0, at)}
      <mark className="hm-highlight">{text.slice(at, at + address.length)}</mark>
      {text.slice(at + address.length)}
    </>
  );
}

export function ConversationPanel({
  id,
  name,
  messages,
  pending,
  voiceState = 'ready',
  hidden,
  className,
  agentRun,
  discussedAddress,
}: ConversationPanelProps) {
  // Layout changes may move scrollTop; only user input should pause following.
  const following = useRef(true);
  const userScrolling = useRef(false);
  const agentRunAnchorFound = agentRun
    ? messages.some((message) => message.id === agentRun.afterMessageId)
    : false;
  return (
    <section
      id={id}
      hidden={hidden}
      className={cn('ag-conversation', className)}
      aria-label={`Conversation with ${name}`}
      aria-busy={pending}
      data-voice-state={voiceState}
    >
      <div className="ag-transcript">
        <MessageScrollerProvider autoScroll defaultScrollPosition="end">
          <TranscriptScrollRestoration hidden={hidden} messages={messages} following={following} />
          <MessageScroller>
            <MessageScrollerViewport
              role="log"
              aria-label={`${name} live transcript`}
              aria-live="polite"
              tabIndex={0}
              onWheelCapture={(event) => {
                userScrolling.current = true;
                if (event.deltaY < 0) following.current = false;
              }}
              onTouchMoveCapture={() => { userScrolling.current = true; }}
              onPointerDownCapture={() => { userScrolling.current = true; }}
              onKeyDownCapture={(event) => {
                if (['ArrowUp', 'ArrowDown', 'PageUp', 'PageDown', 'Home', 'End', ' '].includes(event.key)) {
                  userScrolling.current = true;
                  if (['ArrowUp', 'PageUp', 'Home'].includes(event.key) || (event.key === ' ' && event.shiftKey)) following.current = false;
                }
              }}
              onScroll={(event) => {
                const viewport = event.currentTarget;
                if (!viewport.clientHeight) return;
                const atEnd = viewport.scrollHeight - viewport.scrollTop - viewport.clientHeight <= 8;
                if (atEnd) {
                  following.current = true;
                  userScrolling.current = false;
                } else if (userScrolling.current) {
                  following.current = false;
                }
              }}
            >
              <MessageScrollerContent>
                {messages.map((message) => (
                  <Fragment key={message.id}>
                    <MessageScrollerItem messageId={message.id}>
                      <Message
                        align={message.role === 'user' ? 'end' : 'start'}
                      >
                        <MessageContent>
                          <MessageHeader>
                            {message.role === 'user' ? 'You' : 'Riley'}
                            {message.createdAt && (
                              <time
                                className="ml-2 font-normal"
                                dateTime={new Date(
                                  message.createdAt,
                                ).toISOString()}
                              >
                                {new Intl.DateTimeFormat('en', {
                                  hour: 'numeric',
                                  minute: '2-digit',
                                }).format(new Date(message.createdAt))}
                              </time>
                            )}
                            {message.streaming && (
                              <span className="ml-2 font-normal">Live</span>
                            )}
                          </MessageHeader>
                          <Bubble
                            variant={
                              message.role === 'user' ? 'tinted' : 'ghost'
                            }
                            align={message.role === 'user' ? 'end' : 'start'}
                          >
                            <BubbleContent>
                              {message.role === 'agent'
                                ? renderAgentText(message.text, discussedAddress)
                                : message.text}
                            </BubbleContent>
                          </Bubble>
                        </MessageContent>
                      </Message>
                    </MessageScrollerItem>
                    {agentRun?.afterMessageId === message.id ? (
                      <MessageScrollerItem
                        messageId={`${message.id}-agent-run`}
                      >
                        {agentRun.content}
                      </MessageScrollerItem>
                    ) : null}
                  </Fragment>
                ))}
                {agentRun && !agentRunAnchorFound ? (
                  <MessageScrollerItem messageId="unanchored-agent-run">
                    {agentRun.content}
                  </MessageScrollerItem>
                ) : null}
              </MessageScrollerContent>
            </MessageScrollerViewport>
            <div className="demo-transcript-navigation">
              <MessageScrollerButton behavior="auto" onClick={() => {
                following.current = true;
                userScrolling.current = false;
              }} />
            </div>
          </MessageScroller>
        </MessageScrollerProvider>
      </div>
    </section>
  );
}
