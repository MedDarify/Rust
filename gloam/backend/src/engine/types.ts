import type { Query } from '../core/ask.js';
import type { Block, FileKind, Prefs, Source, Step } from '../views.js';

export type ReadFile = { id: string; name: string; kind: FileKind; text: string };
export type Letter = { id: string; name: string; subject: string; body: string; urgent: boolean };

/** Everything an engine may know for one answer. It never reaches for the database itself. */
export type Ask = {
  question: string;
  history: { role: 'user' | 'assistant'; text: string }[];
  /** Files the person added to this chat. */
  attached: ReadFile[];
  /** Files of the workspace, empty when the person turned the library off. */
  library: ReadFile[];
  /** Letters that wait for an answer. */
  letters: Letter[];
  last: { fileId: string; query: Query } | null;
  prefs: Prefs;
  memories: string[];
  me: string;
  workspace: string;
  today: string;
  project: { name: string; instructions: string } | null;
  think: boolean;
};

export type Outcome = { sources: Source[]; next: string[]; model: string; tokensIn: number; tokensOut: number; last: Ask['last']; remember: string[]; stopped?: 'long' | 'declined' };
/** What an engine hands out while it works. The outcome comes last. */
export type EnginePiece = { type: 'step'; step: Step } | { type: 'text'; text: string } | { type: 'block'; block: Block } | { type: 'outcome'; outcome: Outcome };
