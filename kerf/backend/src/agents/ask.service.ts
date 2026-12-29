import { Injectable } from '@nestjs/common';
import { Peers } from '../common/peers.js';
import { isDown } from '../common/problem.js';
import { usd } from '../core/money.js';
import type { Answer } from '../gen/kerf/agents.js';
import type { Text } from '../gen/kerf/common.js';

const plural = (n: number, one: string, many = `${one}s`) => `${n.toLocaleString('en-US')} ${n === 1 ? one : many}`;
const pct = (x: number) => `${Math.round(x * 100)}%`;
type Rule = [match: RegExp, answer: (p: Peers, text: string) => Promise<Answer>];
const say = (text: string, links: Answer['links'] = [], figures: Answer['figures'] = []): Answer => ({ text, links, figures });

/** Questions it knows, by the words in them. The first match wins. This is not a language model. */
const RULES: Rule[] = [
  [/\b(down|stopped|broken|standing still|not working)\b/, async (p) => {
    const { centers } = await p.production.getFloor({});
    const down = centers.filter((c) => c.state === 'DOWN');
    if (!down.length) return say(`Nothing is stopped. ${plural(centers.filter((c) => c.state === 'RUNNING' || c.state === 'SETUP').length, 'machine')} of ${centers.length} are working.`);
    return say(down.map((c) => `${c.name} is stopped: ${c.stateNote?.toLowerCase() ?? 'no reason given'}.`).join(' '), down.map((c) => ({ kind: 'work-center', id: c.id, title: c.name, note: c.stateNote ?? '' })));
  }],
  [/\b(running|machines?|shop floor|right now)\b/, async (p) => {
    const { centers } = await p.production.getFloor({});
    const busy = centers.filter((c) => c.job);
    return say(`${plural(busy.length, 'machine')} of ${centers.length} are working right now.`, busy.slice(0, 6).map((c) => ({ kind: 'work-order', id: c.job?.workOrderId ?? '', title: `${c.name}: ${c.job?.number}`, note: `${c.job?.good} of ${c.job?.qty} made` })));
  }],
  [/\b(late|behind|overdue)\b(?!.*(invoice|pay|owe))|on time/, async (p) => {
    const [{ orders, total }, s] = await Promise.all([p.production.listWorkOrders({ q: '', status: 'OPEN', page: 0 }), p.production.getSummary({})]);
    const late = orders.filter((w) => w.late);
    return say(`${late.length ? `${late.length} of ${plural(total, 'open work order')} ${late.length === 1 ? 'is' : 'are'} late or will be.` : 'No open work order is late.'} In the last 30 days ${pct(s.onTime)} were finished on time.`, late.slice(0, 6).map((w) => ({ kind: 'work-order', id: w.id, title: `${w.number} ${w.itemName}`, note: `due ${w.due}` })));
  }],
  [/\b(owes?|owed|unpaid|invoices?|receivables?|pay)\b/, async (p) => {
    const { customers } = await p.sales.listCustomers({});
    const s = await p.sales.getSummary({});
    const owing = customers.filter((c) => c.owed > 0).sort((a, b) => b.owed - a.owed).slice(0, 5);
    return say(`Customers owe ${usd(s.owed)}. ${usd(s.overdue)} of that is overdue.`, owing.map((c) => ({ kind: 'customer', id: c.id, title: c.name, note: usd(c.owed) })), owing.map((c) => ({ label: c.name, value: c.owed })));
  }],
  [/\b(low|run(ning)? out|reorder|short|stock|inventory|material)\b/, async (p) => {
    const s = await p.supply.getSummary({});
    return say(s.low ? `${plural(s.low, 'item is', 'items are')} below the reorder point${s.out ? `, and ${s.out} of them have nothing free` : ''}. The shelves hold ${usd(s.value)}.` : `Nothing is low. The shelves hold ${usd(s.value)}.`, s.shortest.map((i) => ({ kind: 'item', id: i.id, title: i.name, note: i.daysLeft == null ? `${i.onHand} ${i.unit}` : `lasts ${plural(i.daysLeft, 'day')}` })));
  }],
  [/\b(revenue|sales|sold|shipped|turnover|money)\b/, async (p) => {
    const s = await p.sales.getSummary({});
    const change = s.shippedBefore ? (s.shippedMonth - s.shippedBefore) / s.shippedBefore : 0;
    return say(`You shipped ${usd(s.shippedMonth)} in the last 30 days, ${pct(Math.abs(change))} ${change >= 0 ? 'more' : 'less'} than in the 30 days before. ${usd(s.backlog)} is still on order.`, [{ kind: 'page', id: 'analytics', title: 'Open analytics', note: '' }]);
  }],
  [/\b(oee|effective|efficien|performance|utili[sz]ation)/, async (p) => {
    const a = await p.production.getAnalytics({ days: 30 });
    const best = [...a.centers].sort((x, y) => y.oee - x.oee);
    return say(`The OEE of the last 30 days is ${pct(a.oeeNow)}, after ${pct(a.oeeBefore)} before. ${best[0].name} does best with ${pct(best[0].oee)}, ${best.at(-1)?.name} worst with ${pct(best.at(-1)?.oee ?? 0)}.`, [{ kind: 'page', id: 'analytics', title: 'Open analytics', note: '' }], best.slice(0, 6).map((c) => ({ label: c.name, value: c.oee })));
  }],
  [/\b(scrap|quality|defects?|ncrs?|inspections?)\b/, async (p) => {
    const [a, s] = await Promise.all([p.production.getAnalytics({ days: 30 }), p.production.getSummary({})]);
    return say(`${(a.scrapRate * 100).toFixed(1)}% of the parts of the last 30 days were scrapped. ${plural(s.openNcrs, 'quality report')} ${s.openNcrs === 1 ? 'is' : 'are'} open and ${plural(s.pendingInspections, 'inspection')} ${s.pendingInspections === 1 ? 'waits' : 'wait'}.`, [{ kind: 'page', id: 'quality', title: 'Open quality', note: '' }]);
  }],
];
const FILLER = /\b(what|which|who|where|when|how|is|are|the|a|an|of|for|show|me|find|about|status|my|our|please|tell)\b|[?!.,]/g;

@Injectable()
export class AskService {
  constructor(private readonly peers: Peers) {}

  async ask({ text }: Text): Promise<Answer> {
    const question = text.toLowerCase();
    try {
      const code = /\b((wo|so|po|inv|qt)-\d+|kf-\d+|[a-z]{2}-[\w-]{3,})\b/i.exec(text)?.[0];
      if (code) return await this.find(code);
      for (const [match, answer] of RULES) if (match.test(question)) return await answer(this.peers, question);
      const words = question.replace(FILLER, ' ').trim();
      if (words.length > 2) return await this.find(words);
    } catch (error) {
      if (isDown(error)) return say('The service that knows this does not answer at the moment. Try again shortly.');
      throw error;
    }
    return say('I can answer questions about machines, late orders, stock, sales, unpaid invoices, OEE and scrap. You can also give me a number, such as WO-24001.');
  }

  private async find(text: string): Promise<Answer> {
    const all = await Promise.allSettled([this.peers.production.search({ text }), this.peers.supply.search({ text }), this.peers.sales.search({ text })]);
    const hits = all.flatMap((r) => (r.status === 'fulfilled' ? r.value.hits : []));
    return hits.length ? say(hits.length === 1 ? 'This is what I found.' : `I found ${hits.length} things for "${text}".`, hits.slice(0, 8)) : say(`I found nothing for "${text}". Try a number such as WO-24001, or ask about machines, late orders, stock, sales or scrap.`);
  }
}
