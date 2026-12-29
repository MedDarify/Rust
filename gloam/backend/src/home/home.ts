import { Controller, Get, HttpCode, Injectable, Post, Query } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { z } from 'zod';
import { Me, Public } from '../common/access.js';
import { like, search } from '../common/fields.js';
import { Check, Problem } from '../common/problem.js';
import { iso } from '../common/views.js';
import { Notice, User } from '../entities/index.js';
import type { Hit, NoticeView } from '../views.js';

/** The parts of the shell that look at everything: search, the bell and the health check. */
@Injectable()
export class HomeService {
  constructor(private readonly db: DataSource) {}

  async search(me: User, q: string): Promise<Hit[]> {
    if (q.length < 2) return [];
    const rows = await this.db.query<(Omit<Hit, 'at'> & { at: Date })[]>(
      `(SELECT 'chat' AS kind, c.id::text, c.title, coalesce((SELECT left(m.text, 160) FROM message m WHERE m.chat_id = c.id AND m.text ILIKE $1 ORDER BY m.seq LIMIT 1), '') AS note, '/app/chats/' || c.id AS href, c.updated_at AS at FROM chat c WHERE c.user_id = $2 AND (c.title ILIKE $1 OR EXISTS (SELECT 1 FROM message m WHERE m.chat_id = c.id AND m.text ILIKE $1)) ORDER BY c.title ILIKE $1 DESC, c.updated_at DESC LIMIT 6)
       UNION ALL (SELECT 'file', f.id::text, f.name, f.note, '/app/library?file=' || f.id, f.updated_at FROM library_file f WHERE f.name ILIKE $1 OR f.text ILIKE $1 ORDER BY f.name ILIKE $1 DESC, f.updated_at DESC LIMIT 6)
       UNION ALL (SELECT 'doc', d.id::text, d.title, '', '/app/documents/' || d.id, d.updated_at FROM doc d WHERE d.title ILIKE $1 OR EXISTS (SELECT 1 FROM jsonb_array_elements(d.blocks) b WHERE b->>'text' ILIKE $1) ORDER BY d.title ILIKE $1 DESC, d.updated_at DESC LIMIT 6)
       UNION ALL (SELECT 'project', p.id::text, p.name, p.about, '/app/projects/' || p.id, p.updated_at FROM project p WHERE p.name ILIKE $1 OR p.about ILIKE $1 LIMIT 4)
       UNION ALL (SELECT 'agent', a.id::text, a.name, a.about, '/app/agents/' || a.id, a.created_at FROM agent a WHERE a.name ILIKE $1 LIMIT 4)
       UNION ALL (SELECT 'mail', m.id::text, m.subject, m.name, '/app/mail?letter=' || m.id, m.at FROM mail m WHERE m.subject ILIKE $1 OR m.name ILIKE $1 OR m.body ILIKE $1 ORDER BY m.at DESC LIMIT 5)`,
      [like(q), me.id],
    );
    return rows.map((r) => ({ ...r, note: r.note.replaceAll('**', ''), at: iso(r.at) }));
  }
  async notices(me: User): Promise<NoticeView[]> {
    const list = await this.db.getRepository(Notice).createQueryBuilder('n').where('n.userId = :id OR n.userId IS NULL', me).orderBy('n.at', 'DESC').take(30).getMany();
    return list.map((n) => ({ id: n.id, kind: n.kind, title: n.title, detail: n.detail, href: n.href, at: iso(n.at), fresh: n.at > me.bellSeenAt }));
  }
  async seen(me: User) {
    await this.db.getRepository(User).update({ id: me.id }, { bellSeenAt: new Date() });
    return { ok: true };
  }
  async health() {
    await this.db.query('SELECT 1').catch(() => {
      throw new Problem(503, 'The database does not answer.');
    });
    return { ok: true };
  }
}

@Controller()
export class HomeController {
  constructor(private readonly home: HomeService) {}
  @Public() @Get('health') health() {
    return this.home.health();
  }
  @Get('search') search(@Me() me: User, @Query(new Check(z.object({ q: search }))) { q }: { q: string }) {
    return this.home.search(me, q);
  }
  @Get('notices') notices(@Me() me: User) {
    return this.home.notices(me);
  }
  @HttpCode(200) @Post('notices/seen') seen(@Me() me: User) {
    return this.home.seen(me);
  }
}
