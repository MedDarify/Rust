import { Body, Controller, Injectable, Post } from '@nestjs/common';
import { z } from 'zod';
import { type HelperId, HELPERS } from '../../shared/events.js';
import { Takes } from '../common/docs.js';
import { pick } from '../common/fields.js';
import { Check, clash } from '../common/problem.js';
import { Desk } from '../desk/desk.js';
import { Live } from '../desk/live.js';
import { Line } from '../entities/index.js';
import { TalksService } from './talks.service.js';

const SPEED = Number(process.env.PRACTICE_PAUSE_MS ?? 2200);
/** Pretend customers. Their names and numbers belong to nobody. */
const CUSTOMERS = {
  patio: { channel: 'PHONE', phone: '(561) 555-0171', lines: ["Hello, I'd like a stone patio behind the house", 'About 5 by 6 meters, before June', 'The second one works for me', 'My name is Elena Marsh', 'Do you guarantee your plants?', 'Thank you, that is all'] },
  question: { channel: 'CHAT', lines: ['Hi, do you take credit cards?', 'And do you also build ponds for fish?', 'Owen Tate', 'owen.tate@example.com', 'No, thanks'] },
  price: { channel: 'PHONE', phone: '(561) 555-0186', lines: ['Hi, how much do you charge for cutting a hedge?', "It's Ruth Calder", 'Okay, thank you'] },
  tree: { channel: 'CHAT', lines: ['I need someone to take down an old tree', 'It is about 8 meters high, next to the garage at 14 Mill Lane', 'The first one please', 'Sam Whitlock', '(561) 555-0193', 'Great, thanks'] },
  letter: { channel: 'EMAIL', name: 'Iris Fontaine', email: 'iris.fontaine@example.com', subject: 'Our courtyard', lines: ["Hello, we'd like new plants for the courtyard of our small hotel. Could you come and have a look?", 'The first one is fine for us.'] },
  stop: { channel: 'PHONE', phone: '(561) 555-0112', lines: ['Please stop calling me', 'Bye'] },
} as const satisfies Record<string, { channel: 'PHONE' | 'CHAT' | 'EMAIL'; phone?: string; name?: string; email?: string; subject?: string; lines: string[] }>;
export type CustomerId = keyof typeof CUSTOMERS;
const IDS = Object.keys(CUSTOMERS) as CustomerId[];

const Call = z.object({ who: pick(IDS).default('patio') });
const Try = z.object({ helper: pick(HELPERS) });

/**
 * Lets a pretend customer call, so the whole team can be seen at work.
 * Every line goes the same way as a real one: through Kafka to the helpers and back.
 */
@Injectable()
export class PracticeService {
  constructor(
    private readonly desk: Desk,
    private readonly talks: TalksService,
    private readonly live: Live,
  ) {}

  async call(who: CustomerId) {
    const shop = await this.desk.shop();
    if (shop.pausedAt) throw clash('Your team has a break. Turn the lights on first.');
    const { lines, ...start } = CUSTOMERS[who];
    // In a real shop a pretend customer counts nowhere.
    const talk = await this.talks.start({ ...start, test: !shop.sample });
    void this.play(talk.id, [...lines]).catch(() => undefined);
    return { id: talk.id };
  }
  private async play(id: string, lines: string[]) {
    const answers = () => this.desk.db.getRepository(Line).countBy({ talkId: id, who: 'HELPER' });
    // On the phone the helper has already said hello.
    const before = await answers();
    for (const [i, text] of lines.entries()) {
      await new Promise((done) => setTimeout(done, i ? SPEED + text.length * (SPEED / 80) : SPEED / 4));
      if (!(await this.talks.one(id)).live) return;
      await this.talks.hear(id, text);
      await this.answered(id, () => answers().then((n) => n > before + i));
    }
  }
  /** Waits for the news that this talk changed, and looks if the answer is there. */
  private answered(id: string, there: () => Promise<boolean>) {
    return new Promise<void>((done, failed) => {
      const look = () => void there().then((yes) => { if (yes) { news.unsubscribe(); clearTimeout(late); done(); } }, failed);
      const news = this.live.talk(id).subscribe(look);
      const late = setTimeout(() => { news.unsubscribe(); failed(new Error('No answer')); }, 60_000);
    });
  }
  /** The owner talks to a helper. It counts nowhere. */
  async try(helper: HelperId) {
    const channel = helper === 'phone' ? 'PHONE' : helper === 'email' ? 'EMAIL' : 'CHAT';
    const talk = await this.talks.start({ channel, test: true });
    return { id: talk.id, token: talk.token };
  }
}

@Controller('practice')
export class PracticeController {
  constructor(private readonly practice: PracticeService) {}
  @Takes(Call) @Post('customers') call(@Body(new Check(Call)) body: z.infer<typeof Call>) {
    return this.practice.call(body.who);
  }
  @Takes(Try) @Post('talks') try(@Body(new Check(Try)) body: z.infer<typeof Try>) {
    return this.practice.try(body.helper);
  }
}
