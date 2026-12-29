import type { PlanId, PlanView } from '../views.js';

/** The limits a workspace can choose. They protect the budget. Nobody pays here. */
export const PLANS: Record<PlanId, PlanView> = {
  FREE: { id: 'FREE', name: 'Small', about: 'To try things out alone', limits: { credits: 1000, storageMb: 200, agents: 2, people: 3 }, points: ['1,000 credits a month', '200 MB of files', '2 agents', '3 people'] },
  PLUS: { id: 'PLUS', name: 'Studio', about: 'For daily work in a small team', limits: { credits: 10_000, storageMb: 2000, agents: 10, people: 15 }, points: ['10,000 credits a month', '2 GB of files', '10 agents', '15 people'] },
  TEAM: { id: 'TEAM', name: 'Company', about: 'For several teams at once', limits: { credits: 50_000, storageMb: 10_000, agents: 50, people: 200 }, points: ['50,000 credits a month', '10 GB of files', '50 agents', '200 people'] },
};

export const LOCAL = 'gloam-local';
/** Dollars for a million tokens, in and out. */
export const MODELS = [
  { id: 'claude-opus-5-6', name: 'Claude Opus 5.6', about: 'Best for hard work and long files', input: 4, output: 20 },
  { id: 'claude-sonnet-5-6', name: 'Claude Sonnet 5.6', about: 'Quick and good for most questions', input: 2, output: 10 },
  { id: 'claude-haiku-5-5', name: 'Claude Haiku 5.5', about: 'Short answers for very little', input: 0.1, output: 0.5 },
] as const;

/** One credit is a tenth of a cent of model time. The built-in engine costs one credit for an answer. */
export function creditsFor(model: string, tokensIn: number, tokensOut: number) {
  const m = MODELS.find((x) => x.id === model);
  if (!m) return 1;
  return Math.max(1, Math.ceil(((tokensIn * m.input + tokensOut * m.output) / 1e6) * 1000));
}
