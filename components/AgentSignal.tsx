'use client';

import { useEffect, useRef } from 'react';
import { smoothAudioLevel, type AgentSignalSnapshot } from '@/lib/agent-signal';

export function AgentSignal({
  activity,
  paused,
}: {
  activity: AgentSignalSnapshot;
  paused: boolean;
}) {
  const wave = useRef<HTMLSpanElement>(null);
  const { state, micEnabled, levelSource } = activity;
  useEffect(() => {
    const element = wave.current;
    if (
      !element ||
      paused ||
      !levelSource ||
      !(state === 'speaking' || (state === 'listening' && micEnabled))
    )
      return;
    const reduced = matchMedia('(prefers-reduced-motion: reduce)');
    let frame = 0;
    let level = 0;
    let last = performance.now();
    function draw(now: number) {
      let sample = 0;
      try {
        sample = levelSource?.getVolumeLevel() ?? 0;
      } catch {
        /* Track ended. */
      }
      level = smoothAudioLevel(sample, level, (now - last) / 1000);
      last = now;
      element?.style.setProperty('--level', String(0.6 + level * 0.85));
      frame = requestAnimationFrame(draw);
    }
    function sync() {
      cancelAnimationFrame(frame);
      element?.style.removeProperty('--level');
      if (!reduced.matches) frame = requestAnimationFrame(draw);
    }
    sync();
    reduced.addEventListener('change', sync);
    return () => {
      reduced.removeEventListener('change', sync);
      cancelAnimationFrame(frame);
      element.style.removeProperty('--level');
    };
  }, [state, levelSource, micEnabled, paused]);
  return (
    <span className="hm-wave" aria-hidden="true" ref={wave}>
      {[7, 16, 11, 23, 16, 10, 6].map((height, index) => (
        <span key={index} style={{ height }} />
      ))}
    </span>
  );
}
