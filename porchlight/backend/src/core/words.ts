/** Finding the approved answer that fits a question. */
const STOP = new Set('a an and any are as at be but by can come could did do does for from get give go had has have hello hey hi how i id if im in is it its just know like me my need of on or our out please so some somebody someone that the their them then there these they this to too us want was we were what when where which who will with would you your yours'.split(' '));
const SAME = [
  ['weekend', 'saturday', 'sunday', 'saturdays', 'sundays', 'weekends'],
  ['open', 'hours', 'close', 'closed', 'opening', 'closing'],
  ['pay', 'payment', 'card', 'cash', 'invoice', 'deposit', 'installment'],
  ['price', 'cost', 'charge', 'quote', 'expensive', 'cheap', 'estimate', 'rate', 'fee'],
  ['lawn', 'grass', 'turf', 'mow', 'mowing'],
  ['tree', 'trees', 'branch', 'stump'],
  ['insured', 'insurance', 'licensed', 'license'],
  ['area', 'far', 'travel', 'town', 'towns', 'deliver', 'serve'],
  ['guarantee', 'warranty', 'die', 'dies', 'replace'],
  ['water', 'watering', 'irrigation', 'sprinkler', 'drip'],
  ['pet', 'dog', 'cat', 'pets', 'dogs'],
  ['long', 'time', 'duration', 'days', 'weeks', 'take'],
  ['start', 'soon', 'soonest', 'earliest', 'begin', 'available'],
  ['patio', 'terrace', 'paving', 'stone', 'pavers'],
];
const group = new Map(SAME.flatMap((list, i) => list.map((w) => [stem(w), `#${i}`] as const)));

function stem(word: string) {
  const w = word.length > 5 ? word.replace(/(ings?|edly|ed|ies|es|ly)$/, '') : word;
  return w.length > 3 ? w.replace(/s$/, '') : w;
}
export function tokens(text: string) {
  return text.toLowerCase().replace(/['’]/g, '').split(/[^a-z0-9]+/).filter((w) => w && !STOP.has(w)).map(stem).map((w) => group.get(w) ?? w);
}

/** 0 to 1: how well the words of `a` are covered by `b`, where rare words count more. */
export function rank<T>(question: string, list: T[], textOf: (item: T) => string[]) {
  const ask = [...new Set(tokens(question))];
  const docs = list.map((item) => ({ item, forms: textOf(item).map((t) => new Set(tokens(t))) }));
  const weight = (w: string) => Math.log(1 + (docs.length + 1) / (1 + docs.filter((d) => d.forms.some((f) => f.has(w))).length));
  const all = ask.reduce((n, w) => n + weight(w), 0);
  if (!all) return [];
  return docs
    .map(({ item, forms }) => {
      const score = Math.max(0, ...forms.map((f) => {
        const hit = ask.filter((w) => f.has(w)).reduce((n, w) => n + weight(w), 0);
        const size = [...f].reduce((n, w) => n + weight(w), 0) || 1;
        // Both ways: the question is covered, and the stored question is not about more than that.
        return (hit / all) * 0.65 + (hit / size) * 0.35;
      }));
      return { item, score };
    })
    .sort((a, b) => b.score - a.score);
}

export const similar = (a: string, b: string) => Math.min(rank(a, [b], (t) => [t])[0]?.score ?? 0, rank(b, [a], (t) => [t])[0]?.score ?? 0);
export const capital = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);
export const firstName = (name: string) => name.trim().split(/\s+/)[0];
/** How we call somebody whose name we do not know yet. */
const NOBODY = /^(Unknown caller|Website visitor)$/;
export const isNobody = (name: string) => NOBODY.test(name);
/** "Call them back" becomes "Call Alice back" as soon as the name is known. */
export const named = (step: string, name: string | undefined | null) => (name && !isNobody(name) ? step.replace(/\bthem\b/, firstName(name)).replace('Answer the question', `Answer ${firstName(name)}'s question`) : step);
/** Ends with exactly one mark. */
export const sentence = (text: string) => { const t = capital(text.trim().replace(/\s+/g, ' ')); return /[.!?]$/.test(t) ? t : `${t}.`; };
/** "someone to cut our hedge" as the shop would say it: "someone to cut their hedge". */
export const theirs = (want: string) => want.replace(/\b(my|our)\b/gi, 'their');
/** The same as the title of a visit: "Cut their hedge". */
export const titleOf = (want: string | undefined) => (want ? sentence(theirs(want).replace(/^(someone|somebody|help|a person) (to|with) /i, '')).replace(/\.$/, '') : 'Garden visit');
