import { Body, Controller, Get, HttpCode, Injectable, Param, Patch, Post } from '@nestjs/common';
import { Not } from 'typeorm';
import { z } from 'zod';
import { PLANS } from '../../core/defaults.js';
import { faceOf } from '../../core/face.js';
import { hashPassword } from '../../core/secrets.js';
import { isTimezone } from '../../core/time.js';
import type { Member } from '../../views.js';
import { Me, OwnerOnly } from '../common/access.js';
import { Takes } from '../common/docs.js';
import { email, password, pick, text, whole } from '../common/fields.js';
import { Check, clash, missing, Uuid, wrong } from '../common/problem.js';
import { Desk } from '../desk/desk.js';
import { Session, Shop, User } from '../entities/index.js';
import { PLANS as PLAN_IDS, ROLES } from '../entities/shop.js';
import { KnowledgeService } from '../team/knowledge.service.js';
import { memberView } from '../views.js';

const minute = whole('a time', 0, 1440);
const ways = z.array(pick(['TEXT', 'EMAIL', 'SCREEN'])).max(3).transform((w) => [...new Set(w)]);
const phone = z.string().trim().max(30, 'That number is too long.');
const Change = z.object({
  name: text('the name of your business', 60), owner: text('the name of the owner', 80), timezone: text('a time zone'), phone, website: z.string().trim().max(120), address: z.string().trim().max(160),
  about: z.string().trim().max(400, 'Keep it under 400 characters.'),
  hours: z.array(z.object({ from: minute, to: minute }).refine((d) => d.from < d.to, 'A day has to close later than it opens.').nullable()).length(7, 'Enter all seven days.'),
  info: z.array(z.object({ topic: text('a topic', 80), text: text('a sentence', 400), source: z.string().trim().max(80).default('Written by you') })).max(40, 'Keep it to 40 sentences.'),
  alerts: z.object({ waiting: ways, answers: ways, visits: ways }), plan: pick(PLAN_IDS),
}).partial();
const Add = z.object({ name: text('a name', 80), email, password, role: pick(ROLES).default('STAFF'), job: z.string().trim().max(60).default(''), phone: phone.default('') });
const Edit = z.object({ name: text('a name', 80), role: pick(ROLES), job: z.string().trim().max(60), phone, active: z.boolean() }).partial();
const Ring = z.object({ ids: z.array(z.uuid()).min(1).max(50) });

@Injectable()
export class ShopService {
  constructor(
    private readonly desk: Desk,
    private readonly knowledge: KnowledgeService,
  ) {}

  async change(input: z.infer<typeof Change>) {
    if (input.timezone && !isTimezone(input.timezone)) throw wrong('Pick a time zone from the list.', 'timezone');
    if (input.plan) {
      const people = await this.desk.db.getRepository(User).countBy({ active: true });
      if (people > PLANS[input.plan].members) throw clash(`This plan is for ${PLANS[input.plan].members === 1 ? 'one person' : `${PLANS[input.plan].members} people`}, and you are ${people}.`, 'plan');
    }
    await this.desk.work(async (w) => {
      await w.m.update(Shop, { id: 1 }, input);
      await this.knowledge.shop(w);
      w.changed('Shop', 'Home', 'Visits');
    });
    this.desk.forget();
    return { ok: true };
  }
  /** One button for everybody: nobody answers, calls or writes until the lights are on again. */
  async pause(paused: boolean) {
    await this.desk.work(async (w) => {
      await w.m.update(Shop, { id: 1 }, { pausedAt: paused ? w.now : null });
      await this.knowledge.shop(w);
      w.changed('Shop', 'Team', 'Home');
    });
    this.desk.forget();
    return { ok: true };
  }

  async members(): Promise<Member[]> {
    return (await this.desk.db.getRepository(User).find({ order: { ring: 'ASC', createdAt: 'ASC' } })).map(memberView);
  }
  async add({ password, ...input }: z.infer<typeof Add>) {
    const shop = await this.desk.shop();
    const users = this.desk.db.getRepository(User);
    if (await users.existsBy({ email: input.email })) throw clash('This email address already has an account.', 'email');
    const n = await users.countBy({ active: true });
    if (n >= PLANS[shop.plan].members) throw clash(`Your plan is for ${PLANS[shop.plan].members === 1 ? 'one person' : `${PLANS[shop.plan].members} people`}. Choose a bigger one first.`);
    const user = await users.save(users.create({ ...input, passwordHash: await hashPassword(password), face: faceOf(input.name), ring: n }));
    return { id: user.id };
  }
  edit(me: User, id: string, input: z.infer<typeof Edit>) {
    return this.desk.work(async (w) => {
      const user = await w.m.findOneBy(User, { id });
      if (!user) throw missing('person');
      const loses = (input.role && input.role !== 'OWNER') || input.active === false;
      if (user.role === 'OWNER' && loses && !(await w.m.existsBy(User, { id: Not(id), role: 'OWNER', active: true }))) throw clash('The shop needs at least one owner.');
      if (input.active === false && me.id === id) throw clash('You cannot close your own account.');
      await w.m.update(User, { id }, input);
      if (input.active === false) await w.m.delete(Session, { userId: id });
      return { ok: true };
    });
  }
  /** Whom the helpers ring first. */
  ring(ids: string[]) {
    return this.desk.work(async (w) => {
      for (const [ring, id] of ids.entries()) await w.m.update(User, { id }, { ring });
      return { ok: true };
    });
  }
}

@Controller('shop')
export class ShopController {
  constructor(private readonly shop: ShopService) {}

  /** Name, opening hours, alerts, plan. Send only what changes. */
  @OwnerOnly() @Takes(Change) @Patch() change(@Body(new Check(Change)) body: z.infer<typeof Change>) {
    return this.shop.change(body);
  }
  /** Everybody of the shop may stop the helpers. */
  @HttpCode(200) @Post('pause') pause() {
    return this.shop.pause(true);
  }
  @HttpCode(200) @Post('resume') resume() {
    return this.shop.pause(false);
  }
  @Get('members') members() {
    return this.shop.members();
  }
  @OwnerOnly() @Takes(Add) @Post('members') add(@Body(new Check(Add)) body: z.infer<typeof Add>) {
    return this.shop.add(body);
  }
  @OwnerOnly() @Takes(Ring) @HttpCode(200) @Post('members/order') order(@Body(new Check(Ring)) body: z.infer<typeof Ring>) {
    return this.shop.ring(body.ids);
  }
  @OwnerOnly() @Takes(Edit) @Patch('members/:id') edit(@Me() me: User, @Param('id', Uuid) id: string, @Body(new Check(Edit)) body: z.infer<typeof Edit>) {
    return this.shop.edit(me, id, body);
  }
}
