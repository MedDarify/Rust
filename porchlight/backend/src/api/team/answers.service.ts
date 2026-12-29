import { Injectable } from '@nestjs/common';
import { In } from 'typeorm';
import { firstName, sentence, similar } from '../../core/words.js';
import type { ReplyData } from '../../shared/events.js';
import type { AnswerState, AnswerView, Asker } from '../../views.js';
import { missing, wrong } from '../common/problem.js';
import { Desk, type Work } from '../desk/desk.js';
import { Answer, Person, type Talk } from '../entities/index.js';
import { answerView } from '../views.js';
import { KnowledgeService } from './knowledge.service.js';

const ALIKE = 0.62;

@Injectable()
export class AnswersService {
  constructor(
    private readonly desk: Desk,
    private readonly knowledge: KnowledgeService,
  ) {}

  /** A helper did not know something. Nobody hears the suggestion before the owner says yes to it. */
  async ask(w: Work, asked: NonNullable<ReplyData['question']>, talk: Talk, person: Person | null) {
    const open = await w.m.findBy(Answer, { state: 'WAITING' });
    const same = open.find((a) => [a.question, ...a.quotes].some((q) => similar(q, asked.text) >= ALIKE));
    const asker: Asker = { personId: person?.id ?? null, name: person?.name ?? 'Website visitor', face: person?.face ?? { skin: 0, hair: 0, style: 0, shirt: 0, extra: 0, back: 0 }, channel: talk.channel, at: w.now.toISOString() };
    if (same) {
      same.quotes = [...new Set([...same.quotes, asked.quote])].slice(-6);
      if (!same.askers.some((a) => a.personId && a.personId === asker.personId)) same.askers = [...same.askers, asker].slice(-20);
      same.updatedAt = w.now;
      await w.m.save(same);
    } else {
      await w.m.insert(Answer, { question: asked.text, text: asked.suggestion, source: asked.source, quotes: [asked.quote], askers: [asker], createdAt: w.now, updatedAt: w.now });
      await w.notice('ANSWER', 'A helper needs an answer', asked.text, '/app/team/answers', 'answers');
    }
    w.changed('Answers', 'Home');
  }
  async used(w: Work, id: string) {
    await w.m.increment(Answer, { id }, 'uses', 1);
    return w.m.findOneBy(Answer, { id });
  }

  async list(): Promise<{ waiting: AnswerView[]; approved: AnswerView[]; refused: AnswerView[] }> {
    const all = await this.desk.db.getRepository(Answer).find({ order: { updatedAt: 'DESC' } });
    const of = (state: AnswerState) => all.filter((a) => a.state === state).map(answerView);
    return { waiting: of('WAITING'), approved: of('APPROVED'), refused: of('REFUSED') };
  }
  add(input: { question: string; text: string }) {
    return this.desk.work(async (w) => {
      const answer = await w.m.save(w.m.create(Answer, { question: sentence(input.question).replace(/\.$/, '?'), text: input.text, state: 'APPROVED', source: 'Written by you', createdAt: w.now, updatedAt: w.now }));
      this.knowledge.answer(w, answer);
      w.changed('Answers');
      return { id: answer.id };
    });
  }
  change(id: string, input: { question?: string; text?: string; state?: AnswerState; tell?: boolean }) {
    return this.desk.work(async (w) => {
      const answer = await w.m.findOneBy(Answer, { id });
      if (!answer) throw missing('answer');
      const was = answer.state;
      Object.assign(answer, { ...(input.question && { question: input.question }), ...(input.text !== undefined && { text: input.text }), ...(input.state && { state: input.state }), updatedAt: w.now });
      if (answer.state === 'APPROVED' && !answer.text.trim()) throw wrong('Write the answer first.', 'text');
      await w.m.save(answer);
      // From this message on, all helpers use the answer.
      if (was === 'APPROVED' || answer.state === 'APPROVED') this.knowledge.answer(w, answer);
      let told = 0;
      if (was !== 'APPROVED' && answer.state === 'APPROVED') {
        const people = await w.m.findBy(Person, { id: In(answer.askers.map((a) => a.personId).filter((x) => !!x)) });
        for (const p of people) {
          // The question was the only thing they waited for.
          if (p.waitingSince && p.step.endsWith('question')) Object.assign(p, { waitingSince: null, step: '', stepBy: null });
          await w.m.save(p);
          if (!input.tell || p.leaveAlone) continue;
          const via = p.phone ? 'TEXT' : 'EMAIL';
          const to = p.phone ?? p.email;
          if (!to) continue;
          told++;
          w.order(undefined, { ref: `answer:${answer.id}`, kind: 'NEWS', personId: p.id, name: p.name, via, to, ...(via === 'EMAIL' && { subject: 'Your question' }), text: `Hi ${firstName(p.name)}, this is the AI helper of ${w.shop.name}. You asked: "${answer.question}" ${answer.text}` });
        }
        w.changed('People');
      }
      w.changed('Answers', 'Home');
      return { ok: true, told };
    });
  }
  remove(id: string) {
    return this.desk.work(async (w) => {
      const { affected } = await w.m.delete(Answer, { id });
      if (!affected) throw missing('answer');
      this.knowledge.forget(w, id);
      w.changed('Answers', 'Home');
      return { ok: true };
    });
  }
}
