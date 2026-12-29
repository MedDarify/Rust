import Anthropic from '@anthropic-ai/sdk';
import { Injectable, Logger } from '@nestjs/common';
import { blockId } from '../core/drafts.js';
import { LOCAL, MODELS } from '../core/plans.js';
import { improve, shorten, summary, tokensOf } from '../core/text.js';
import type { DocBlock, Models, Suggestion } from '../views.js';
import { answerWithClaude, changeWithClaude, sayProblem } from './claude.js';
import { answerLocally } from './local.js';
import type { Ask, EnginePiece } from './types.js';

/** Chooses who answers: the built-in engine, or Claude when the server has a key. */
@Injectable()
export class EngineService {
  private readonly log = new Logger('Engine');
  private readonly client = process.env.ANTHROPIC_API_KEY ? new Anthropic({ maxRetries: 2 }) : null;

  models(): Models {
    return {
      key: !!this.client,
      models: [
        { id: LOCAL, name: 'Gloam built-in', about: 'Answers from your files and does the arithmetic. No language model.', ready: true, price: '1 credit for an answer' },
        ...MODELS.map((m) => ({ id: m.id, name: m.name, about: m.about, ready: !!this.client, price: `${(m.input + m.output * 0.5).toFixed(m.input < 1 ? 1 : 0)} credits for about 750 words in and 400 out` })),
      ],
    };
  }
  /** An unknown model, or one without a key, becomes the best one that works. */
  pick(wish: string) {
    const model = this.models().models.find((m) => m.id === wish && m.ready);
    return model?.id ?? (this.client ? MODELS[0].id : LOCAL);
  }

  answer(model: string, ask: Ask, signal: AbortSignal): AsyncGenerator<EnginePiece> {
    return this.client && model !== LOCAL ? answerWithClaude(this.client, model, ask, signal) : answerLocally(ask, signal);
  }
  problem(error: unknown) {
    this.log.error(error instanceof Error ? error.stack : error);
    return sayProblem(error);
  }

  /** Changes to a document, as a proposal. */
  async change(model: string, blocks: DocBlock[], ids: string[], wish: string): Promise<Suggestion & { model: string; tokensIn: number; tokensOut: number }> {
    if (this.client && model !== LOCAL) {
      const { changes, ...rest } = await changeWithClaude(this.client, model, blocks, ids, wish);
      const known = changes.flatMap(({ id, after }) => {
        const before = blocks.find((b) => b.id === id)?.text;
        return before === undefined || before === after ? [] : [{ id, before, after }];
      });
      return { ...rest, changes: known, model };
    }
    return { ...changeLocally(blocks, ids, wish), model: LOCAL, tokensIn: tokensOf(blocks.map((b) => b.text).join(' ')), tokensOut: 0 };
  }
}

export function changeLocally(blocks: DocBlock[], ids: string[], wish: string): Suggestion {
  const low = wish.toLowerCase();
  const scope = blocks.filter((b) => (ids.length ? ids.includes(b.id) : b.type === 'text' || b.type === 'note' || b.type === 'bullet'));
  const each = (note: string, change: (text: string) => string): Suggestion => {
    const changes = scope.map((b) => ({ id: b.id, before: b.text, after: change(b.text) })).filter((c) => c.after && c.after !== c.before);
    return { note: changes.length ? note : 'I found nothing to change here. The text is already short and plain.', changes, added: [] };
  };
  if (/\b(short|shorter|shorten|cut|trim|concise)\b/.test(low)) return each('Kept the sentences that carry the meaning, and said them with fewer words.', shorten);
  if (/\b(summar|tl;?dr|key points)/.test(low)) {
    const points = summary(scope.map((b) => b.text).join('\n'), 3);
    return points.length ? { note: 'Added a summary at the end, made of your own sentences.', changes: [], added: [{ id: blockId(), type: 'heading', text: 'In short' }, ...points.map((text): DocBlock => ({ id: blockId(), type: 'bullet', text }))] } : { note: 'There is not enough text for a summary yet.', changes: [], added: [] };
  }
  if (/\b(clear|clearer|plain|plainer|simple|simpler|improve|better|fix|polish|grammar)\b/.test(low)) return each('Took out filler words and used plainer ones.', improve);
  return { note: 'The built-in engine can make a text shorter, make it plainer, or add a summary. For other wishes, choose a Claude model.', changes: [], added: [] };
}
