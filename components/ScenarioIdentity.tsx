'use client';

import Image from 'next/image';
import { ArrowUpRight, Menu, CodeXml } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Button } from './ui/button';
import { DialogTrigger } from './ui/dialog';
import type { ScenarioPresentation } from '@/lib/presentation';

const recipeUrl = process.env.NEXT_PUBLIC_RECIPE_URL;
export function ScenarioIdentity({
  scenario,
  onInspect,
  onFeedback,
  buildAction,
}: {
  scenario: ScenarioPresentation;
  onInspect: () => void;
  onFeedback: () => void;
  buildAction: React.ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const headerRef = useRef<HTMLElement>(null);
  useEffect(() => {
    const header = headerRef.current;
    const shell = header?.closest<HTMLElement>('.demo-shell');
    if (!header || !shell) return;
    const update = () =>
      shell.style.setProperty(
        '--demo-header-bottom',
        `${Math.ceil(header.getBoundingClientRect().bottom + window.scrollY)}px`
      );
    const observer = new ResizeObserver(update);
    observer.observe(header);
    update();
    return () => {
      observer.disconnect();
      shell.style.removeProperty('--demo-header-bottom');
    };
  }, []);
  return (
    <header
      ref={headerRef}
      className="hm-header"
      onKeyDown={(e) => {
        if (e.key === 'Escape') setOpen(false);
      }}
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget)) setOpen(false);
      }}
    >
      <a className="demo-skip" href="#main-content">
        Skip to main content
      </a>
      <div className="hm-brand">
        <a
          className="hm-logo"
          href="https://www.agora.io/en/"
          target="_blank"
          rel="noopener noreferrer"
          aria-label="Agora website (opens in a new tab)"
        >
          <Image src="/agora-logo.svg" alt="Agora" width={92} height={32} priority />
        </a>
        <div className="hm-identity">
          <h1>{scenario.name}</h1>
          <p>{scenario.purpose}</p>
        </div>
      </div>
      <button
        className="hm-menu"
        aria-label="Demo tools"
        aria-controls="hm-tools"
        aria-expanded={open}
        onClick={() => setOpen(!open)}
      >
        <Menu />
      </button>
      <nav id="hm-tools" data-open={open} aria-label="Demo tools" onClick={() => setOpen(false)}>
        <DialogTrigger asChild>
          <Button variant="ghost" size="sm" aria-label="Open FAQ" title="FAQ">
            <span className="demo-tool-label">FAQ</span>
          </Button>
        </DialogTrigger>
        <Button
          variant="ghost"
          size="sm"
          onClick={onInspect}
          aria-label="Open Inspector"
          title="Inspector"
        >
          <span className="demo-tool-label">Inspector</span>
        </Button>
        <Button
          variant="ghost"
          size="sm"
          onClick={onFeedback}
          aria-label="Share feedback"
          title="Feedback"
        >
          <span className="demo-tool-label">Feedback</span>
        </Button>
        {recipeUrl ? (
        <Button asChild size="sm" variant="outline">
          <a
            href={recipeUrl}
            target="_blank"
            rel="noopener"
            referrerPolicy="origin"
            aria-label="View Recipe (opens in a new tab)"
          >
            View Recipe <ArrowUpRight aria-hidden="true" data-icon="inline-end" />
          </a>
        </Button>
        ) : null}
        <span className="hm-build">
          <CodeXml aria-hidden="true" />
          {buildAction}
        </span>
      </nav>
    </header>
  );
}
