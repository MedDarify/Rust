import { Injectable, Logger, type OnApplicationBootstrap } from '@nestjs/common';
import { firstName } from '../../core/words.js';
import { type AnswerKnowledge, type HelperKnowledge, type RulesKnowledge, type ShopKnowledge, TOPICS } from '../../shared/events.js';
import type { Work } from '../desk/desk.js';
import { Desk } from '../desk/desk.js';
import { Answer, Helper, Person, Shop } from '../entities/index.js';

/**
 * Tells the helpers what they may know and do. It all goes into one compacted topic,
 * where Kafka keeps the newest message of every key: "shop", "rules", "helper:phone", "answer:<id>".
 */
@Injectable()
export class KnowledgeService implements OnApplicationBootstrap {
  constructor(private readonly desk: Desk) {}

  async onApplicationBootstrap() {
    // Everything once at every start. Compaction throws the copies away, and a new or emptied Kafka is complete again.
    if (await this.desk.find()) await this.desk.work((w) => this.everything(w));
  }
  async everything(w: Work) {
    await this.shop(w);
    for (const helper of await w.m.find(Helper)) this.helper(w, helper);
    const answers = await w.m.findBy(Answer, { state: 'APPROVED' });
    for (const answer of answers) this.answer(w, answer);
    new Logger('Knowledge').log(`Told the helpers about the shop and ${answers.length} approved answers`);
  }

  private put(w: Work, key: string, type: 'shop' | 'helper' | 'answer' | 'rules', data: ShopKnowledge | HelperKnowledge | AnswerKnowledge | RulesKnowledge | null) {
    w.send({ topic: TOPICS.knowledge, key, type, data });
  }
  /** Also the rules, because both live in the shop. */
  async shop(w: Work) {
    const s = await w.m.findOneByOrFail(Shop, { id: 1 });
    const alone = await w.m.find(Person, { where: { leaveAlone: true }, select: { id: true, phone: true, email: true } });
    this.put(w, 'shop', 'shop', { name: s.name, owner: firstName(s.owner), phone: s.phone, about: s.about, timezone: s.timezone, hours: s.hours, info: s.info, paused: !!s.pausedAt });
    this.put(w, 'rules', 'rules', { from: s.rules.from, to: s.rules.to, maxTries: s.rules.maxTries, alone: alone.flatMap((p) => [p.id, p.phone, p.email]).filter((x) => !!x) as string[] });
  }
  helper(w: Work, h: Helper) {
    this.put(w, `helper:${h.id}`, 'helper', { id: h.id, on: h.on, ...h.settings });
  }
  answer(w: Work, a: Answer) {
    this.put(w, `answer:${a.id}`, 'answer', a.state === 'APPROVED' ? { id: a.id, question: a.question, text: a.text, quotes: a.quotes } : null);
  }
  /** A message without a value removes its key from the topic. */
  forget(w: Work, answerId: string) {
    this.put(w, `answer:${answerId}`, 'answer', null);
  }
}
