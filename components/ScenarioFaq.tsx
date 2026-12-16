'use client';

import { ChevronDown } from 'lucide-react';
import {
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from './ui/dialog';

const questions = [
  {question:'What should I ask?',answer:'Try “Show me three-bedroom homes under $1,500,000 in the South Bay.” Compare two, save one and ask for a tour.'},
  {question:'How do callbacks work?',answer:'End a voice call or save a search, choose Follow-up and start the next browser call. Your latest completed search, saved homes and simulated tours stay on this device for up to seven days. Reset clears them. No phone is dialed.'},
  {question:'Are the homes and tours real?',answer:'The default homes and images are fictional. A developer can configure Repliers sample data. Tours use two simulated calendars in the property’s local time. No external reservations are made.'},
  {question:'Do I need a microphone?',answer:'Only for voice. Each call runs for up to ten minutes. The property cards work independently.'},
];

export function ScenarioFaq() {
  return (
    <DialogContent className="demo-inspector demo-faq-drawer">
      <DialogHeader className="demo-faq-heading">
        <DialogTitle>Frequently asked questions</DialogTitle>
        <DialogDescription>How to get started, what to ask, and what to expect.</DialogDescription>
      </DialogHeader>
      <div className="demo-faq-list">
        {questions.map(({ question, answer }) => (
          <details className="demo-faq-item" key={question}>
            <summary>
              <span>{question}</span>
              <ChevronDown className="demo-faq-chevron" size={16} aria-hidden="true" />
            </summary>
            <p>{answer}</p>
          </details>
        ))}
      </div>
    </DialogContent>
  );
}
