/** Words of a text, small and without endings, so "regions" finds "Region". */
export const stem = (w: string) => {
  if (w.length <= 3) return w;
  if (w.endsWith('ies') && w.length > 4) return `${w.slice(0, -3)}y`;
  if (/(ss|us|is)$/.test(w)) return w;
  if (/(ches|shes|xes|sses|zes)$/.test(w)) return w.slice(0, -2);
  return w.endsWith('s') ? w.slice(0, -1) : w;
};
export const split = (text: string) => text.toLowerCase().normalize('NFKD').replace(/\p{M}/gu, '').replace(/[_-]/g, ' ').match(/[\p{L}\p{N}]+/gu) ?? [];
export const words = (text: string) => split(text).map(stem);

const STOP = new Set(
  'a an and are as at be been but by can could did do does for from had has have how i if in into is it its just me my no not of on or our out over please so some such than that the their them then there these they this to too up us was we were what when where which who why will with would you your about after all also any before between both during each few more most other own same should very tell show give find want need know say says said'.split(' ').map(stem),
);
/** The words that carry meaning. */
export const keywords = (text: string) => words(text).filter((w) => w.length > 1 && !STOP.has(w));
