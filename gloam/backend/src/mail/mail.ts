import { Body, Controller, Get, HttpCode, Injectable, Param, Patch, Post, Query } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { z } from 'zod';
import { Me } from '../common/access.js';
import { Takes } from '../common/docs.js';
import { like, pick, search, text } from '../common/fields.js';
import { Check, clash, missing, Uuid } from '../common/problem.js';
import { iso } from '../common/views.js';
import { WorkspaceService } from '../common/workspace.service.js';
import { question, reply } from '../core/triage.js';
import { Mail, MAIL_LABELS, type User } from '../entities/index.js';
import type { MailView } from '../views.js';

const List = z.object({ box: z.enum(['IN', 'SENT']).catch('IN'), label: z.enum(MAIL_LABELS).optional().catch(undefined), open: z.stringbool().catch(false), q: search });
const Change = z.object({ read: z.boolean(), label: pick(MAIL_LABELS) }).partial();
const Answer = z.object({ subject: text('a subject', 200), body: text('an answer', 10_000) });
const view = (m: Mail): MailView => ({ id: m.id, box: m.box, name: m.name, address: m.address, subject: m.subject, body: m.body, label: m.label, urgent: m.urgent, read: m.read, at: iso(m.at), by: m.by });

/** The shared inbox. There is no mail server behind it: a sent letter only moves to the sent box. */
@Injectable()
export class MailService {
  constructor(
    private readonly db: DataSource,
    private readonly workspace: WorkspaceService,
  ) {}
  private get mails() {
    return this.db.getRepository(Mail);
  }
  async list(f: z.infer<typeof List>) {
    const query = this.mails.createQueryBuilder('m').where('m.box = :box', f).orderBy('m.at', 'DESC').addOrderBy('m.id').take(200);
    if (f.label) query.andWhere('m.label = :label', f);
    if (f.open) query.andWhere("m.label = 'REPLY' AND m.by IS NULL");
    if (f.q) query.andWhere('(m.subject ILIKE :q OR m.name ILIKE :q OR m.body ILIKE :q)', { q: like(f.q) });
    const [list, counts] = await Promise.all([query.getMany(), this.db.query<{ unread: number; open: number }[]>("SELECT count(*) FILTER (WHERE NOT read)::int AS unread, count(*) FILTER (WHERE label = 'REPLY' AND by IS NULL)::int AS open FROM mail WHERE box = 'IN'")]);
    return { mails: list.map(view), ...counts[0] };
  }
  private async one(id: string) {
    const mail = await this.mails.findOneBy({ id });
    if (!mail) throw missing('letter');
    return mail;
  }
  async change(id: string, change: z.infer<typeof Change>) {
    await this.one(id);
    await this.mails.update({ id }, change);
    return { ok: true };
  }
  async draft(me: User, id: string) {
    const mail = await this.one(id);
    return { subject: /^re:/i.test(mail.subject) ? mail.subject : `Re: ${mail.subject}`, body: reply(mail, me.name), question: question(mail.body) };
  }
  async answer(me: User, id: string, input: z.infer<typeof Answer>) {
    const mail = await this.one(id);
    if (mail.box === 'SENT') throw clash('This letter was sent from here.');
    await this.db.transaction(async (m) => {
      const mine = await m.createQueryBuilder().update(Mail).set({ by: me.name, read: true }).where('id = :id AND by IS NULL', { id }).execute();
      if (!mine.affected) throw clash(`${mail.by} already answered this letter.`);
      await m.insert(Mail, { box: 'SENT', name: mail.name, address: mail.address, ...input, by: me.name, read: true });
      await this.workspace.log(me.name, 'Answered a letter', `${mail.name}: ${mail.subject}`, m);
    });
    return { ok: true };
  }
}

@Controller('mail')
export class MailController {
  constructor(private readonly mail: MailService) {}
  @Get() list(@Query(new Check(List)) query: z.infer<typeof List>) {
    return this.mail.list(query);
  }
  @Takes(Change) @Patch(':id') change(@Param('id', Uuid) id: string, @Body(new Check(Change)) body: z.infer<typeof Change>) {
    return this.mail.change(id, body);
  }
  @Get(':id/draft') draft(@Me() me: User, @Param('id', Uuid) id: string) {
    return this.mail.draft(me, id);
  }
  @Takes(Answer) @HttpCode(200) @Post(':id/answer') answer(@Me() me: User, @Param('id', Uuid) id: string, @Body(new Check(Answer)) body: z.infer<typeof Answer>) {
    return this.mail.answer(me, id, body);
  }
}
