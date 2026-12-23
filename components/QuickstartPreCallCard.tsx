'use client';

import {
  Loader2,
  Mic,
  Search,
  CalendarDays,
  Columns2,
  Heart,
  MapPin,
  CircleDollarSign,
  BedDouble,
} from 'lucide-react';
import { Button } from '@/ui';
import { Alert, AlertDescription } from './ui/alert';
import { UseCaseRequestLink } from './DemoFeedback';
import type { ScenarioPresentation } from '@/lib/presentation';
import { dollars, type Board } from '@/lib/homes';

// Production analytics identifies the Build action by its call phase.
export function PreCallBuildButton({ onBuild }: { onBuild: React.MouseEventHandler<HTMLButtonElement> }) {
  return <Button variant="quiet" data-recipe-build="" onClick={onBuild}>Build Now</Button>;
}

export function QuickstartPreCallCard({
  scenario,
  board,
  tools,
  follow,
  isLoading,
  disabled,
  error,
  onStart,
  onRequestUseCase,
}: {
  scenario: ScenarioPresentation;
  board?: Board;
  tools: boolean;
  follow: boolean;
  isLoading: boolean;
  disabled?: boolean;
  error: string | null;
  onStart: () => void;
  onRequestUseCase: () => void;
}) {
  const adviceOnly = Boolean(board) && !tools;
  const empty = follow && board?.searched && !board.results.length && !board.visits.length;
  const tour = board?.visits[0];
  const filters = board?.filters;
  const intro = empty
    ? 'Your last search had no matches. Tell Riley which filter you’d like to change.'
    : !follow
    ? scenario.summary
    : tour
    ? 'Your tour of ' +
      tour.home.address +
      ' is coming up. Review it or change the time with Riley.'
    : 'Review your saved search or adjust your filters with Riley.';
  return (
    <section className="hm-welcome">
      <h2>
        {adviceOnly
          ? 'Ask Riley for tips'
          : empty
          ? 'Let’s revisit your search'
          : follow
          ? 'Welcome back'
          : 'Let’s find a home'}
      </h2>
      {adviceOnly ? (
        <div className="hm-advice" role="status">
          Voice tools are offline. Use the filters and cards to search, save homes and plan a
          simulated tour.
        </div>
      ) : (
        <p>{intro}</p>
      )}
      <button
        className="hm-btn primary"
        disabled={disabled || isLoading}
        aria-busy={isLoading}
        onClick={onStart}
      >
        {isLoading ? <Loader2 className="animate-spin" /> : <Mic />}
        {isLoading
          ? 'Connecting…'
          : error
          ? 'Retry call'
          : follow && !adviceOnly
          ? 'Start follow-up'
          : 'Talk to Riley'}
      </button>
      {error && (
        <Alert variant="destructive">
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}
      <small>Microphone required · 10-minute demo</small>
      <UseCaseRequestLink onOpen={onRequestUseCase} />
      {adviceOnly ? (
        <div className="hm-tips">
          <h3>Try asking</h3>
          <p>
            <Search />
            “How should I narrow down my home search?”
          </p>
          <p>
            <Columns2 />
            “What should I compare between two homes?”
          </p>
          <p>
            <CalendarDays />
            “What should I look for during a tour?”
          </p>
        </div>
      ) : follow && !empty && filters && board ? (
        <div className="hm-tips">
          <h3>Saved on this device</h3>
          <p>
            <MapPin />
            {filters.area} · {filters.maxPrice ? dollars(filters.maxPrice) + ' max' : 'Any price'} ·{' '}
            {filters.beds ? filters.beds + '+ beds' : 'Any beds'}
          </p>
          <p>
            <Heart />
            {board.saved.length} saved {board.saved.length === 1 ? 'home' : 'homes'}
          </p>
          <p>
            <CalendarDays />
            {board.visits.length} upcoming {board.visits.length === 1 ? 'tour' : 'tours'}
          </p>
        </div>
      ) : (
        <div className="hm-tips">
          <h3>Try asking</h3>
          {empty ? (
            <>
              <p>
                <CircleDollarSign />
                “Raise my budget to $1.5 million.”
              </p>
              <p>
                <MapPin />
                “What other areas can we try?”
              </p>
              <p>
                <BedDouble />
                “What if I change the bedroom count?”
              </p>
            </>
          ) : (
            <>
              <p>
                <Search />
                “Show me three-bedroom homes in South Bay under $1.5 million.”
              </p>
              <p>
                <Columns2 />
                “Which of these homes has more space?”
              </p>
              <p>
                <CalendarDays />
                “Can I tour this one on Thursday?”
              </p>
            </>
          )}
        </div>
      )}
    </section>
  );
}
