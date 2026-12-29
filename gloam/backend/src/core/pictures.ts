import type { PictureForm, Recipe } from '../views.js';
import { hash, random } from './random.js';
import { words } from './words.js';

export const FORMS = ['BLOOM', 'DUNES', 'ORB', 'RIBBON', 'FACETS', 'HORIZON'] as const satisfies readonly PictureForm[];
export const RATIOS = ['1:1', '4:3', '16:9', '3:4'] as const;

const FORM_WORDS: Record<PictureForm, string> = {
  BLOOM: 'flower bloom petal rose tulip lily daisy blossom garden plant leaf bouquet spring poppy',
  DUNES: 'dune desert sand wave sea ocean water hill mountain landscape valley river cloth fabric field',
  ORB: 'orb sphere ball sun moon planet bubble lamp light drop pearl circle globe bulb glow',
  RIBBON: 'ribbon silk smoke flow music sound wind curve line hair feather motion river aurora',
  FACETS: 'crystal glass cube gem diamond ice prism facet mosaic stone geometric city building shard',
  HORIZON: 'sky sunset sunrise dawn dusk evening morning horizon cloud fog mist weather night summer winter',
};
const COLORS: Record<string, string[]> = {
  red: ['#e5383b', '#ff7b6b'], orange: ['#ff8c42', '#ffb26b'], yellow: ['#ffd23f', '#fff0a3'], gold: ['#e0a526', '#ffe09a'], green: ['#2a9d6f', '#a8e6b8'], mint: ['#8be0c3', '#d9fbea'], teal: ['#16808a', '#7fdbda'], blue: ['#2f6fed', '#9cc4ff'], navy: ['#152a5c', '#5877c9'], purple: ['#7b4fe0', '#c9b0ff'], violet: ['#7b4fe0', '#c9b0ff'], lilac: ['#b89cf0', '#e8dcff'], pink: ['#f06ba8', '#ffc2dd'], coral: ['#ff6f59', '#ffc0a8'], peach: ['#ffb08a', '#ffe0cc'], brown: ['#8a5a3b', '#d8b08c'], white: ['#ffffff', '#eceff6'], black: ['#16161c', '#4a4a58'], grey: ['#8c8f9c', '#d5d7df'], gray: ['#8c8f9c', '#d5d7df'], silver: ['#aab2c0', '#eef1f6'], cream: ['#fff3dc', '#f6ddb5'], turquoise: ['#22b8b0', '#a5efe6'],
};
const MOODS: [RegExp, string[]][] = [
  [/\b(sunset|dusk|evening|autumn|fire|warm|lamp)\b/i, ['#ff8a5b', '#ffd08a', '#f29ac0', '#8d7be8', '#fff1dc']],
  [/\b(sunrise|dawn|morning|spring|soft|baby)\b/i, ['#ffc9a8', '#ffe9c9', '#c7d9ff', '#f7c6e0', '#ffffff']],
  [/\b(sea|ocean|water|rain|cool|calm|winter|ice)\b/i, ['#2f7fd6', '#8fd3f4', '#d9f3ff', '#5b67d8', '#ffffff']],
  [/\b(forest|garden|leaf|nature|jungle|moss|summer)\b/i, ['#2f8f5b', '#bfe89a', '#f7f3b2', '#1c5f55', '#ffffff']],
  [/\b(night|space|dark|midnight|galaxy|moon)\b/i, ['#1a1b4b', '#5b4bc4', '#c56bd6', '#0f1024', '#9fb4ff']],
  [/\b(desert|sand|earth|clay|coffee)\b/i, ['#c96f3b', '#f3c08b', '#fbe7cf', '#8a4b3a', '#ffffff']],
];
const USUAL = ['#ff9a6b', '#ffd98f', '#f5a7cf', '#a9b9ff', '#ffffff'];

/** Which colours, shape and light the words ask for. The same words and seed always give the same picture. */
export function recipe(prompt: string, seed: number, wish: { form?: PictureForm; ratio?: Recipe['ratio'] } = {}): Recipe {
  const r = random(hash(`${prompt.toLowerCase().trim()}|${seed}`));
  const said = new Set(words(prompt));
  const form = wish.form ?? FORMS.map((f) => ({ f, n: FORM_WORDS[f].split(' ').filter((w) => said.has(w)).length })).sort((a, b) => b.n - a.n).find((x) => x.n)?.f ?? r.pick(FORMS);
  const named = [...said].flatMap((w) => COLORS[w] ?? []);
  const mood = MOODS.find(([p]) => p.test(prompt))?.[1] ?? USUAL;
  const colors = [...new Set([...named, ...r.shuffle(mood)])].slice(0, 5);
  const text = prompt.toLowerCase();
  const about = (n: number, spread: number) => Math.round(Math.min(1, Math.max(0, n + (r.next() - 0.5) * spread)) * 100) / 100;
  return {
    seed: r.int(1, 1_000_000), form, colors, prompt,
    light: about(/\b(dark|night|moody|deep|midnight)\b/.test(text) ? 0.28 : /\b(bright|light|airy|white)\b/.test(text) ? 0.8 : 0.6, 0.12),
    soft: about(/\b(blur|blurred|soft|dream|dreamy|foggy|misty|haze)\b/.test(text) ? 0.9 : /\b(sharp|crisp|clear|hard)\b/.test(text) ? 0.15 : 0.55, 0.25),
    grain: about(/\b(film|grain|grainy|vintage|analog)\b/.test(text) ? 0.7 : 0.2, 0.1),
    count: form === 'BLOOM' ? r.int(4, 8) : r.int(2, 6),
    ratio: wish.ratio ?? '1:1',
  };
}
export const four = (prompt: string, seed: number, wish: { form?: PictureForm; ratio?: Recipe['ratio'] } = {}) => [0, 1, 2, 3].map((i) => recipe(prompt, seed + i * 7919, wish));

const mix = (a: string, b: string, t: number) => {
  const at = (c: string, i: number) => parseInt(c.slice(1 + i * 2, 3 + i * 2), 16);
  return `#${[0, 1, 2].map((i) => Math.round(at(a, i) * (1 - t) + at(b, i) * t).toString(16).padStart(2, '0')).join('')}`;
};
const near = (n: number) => Math.round(Math.min(1, Math.max(0, n)) * 100) / 100;

/** Changes a picture as asked. Null when the words ask for nothing this can do. */
export function change(from: Recipe, wish: string): Recipe | null {
  const text = wish.toLowerCase();
  const next = { ...from };
  let done = false;
  const when = (p: RegExp, act: () => void) => {
    if (!p.test(text)) return;
    act();
    done = true;
  };
  when(/\bdark(er)?\b|\bnight\b/, () => (next.light = near(next.light - 0.22)));
  when(/\b(light|bright)(er)?\b/, () => (next.light = near(next.light + 0.2)));
  when(/\bwarm(er)?\b/, () => (next.colors = next.colors.map((c) => mix(c, '#ff9a4d', 0.32))));
  when(/\b(cool|cold)(er)?\b/, () => (next.colors = next.colors.map((c) => mix(c, '#4d8dff', 0.32))));
  when(/\bsoft(er)?\b|\bblur/, () => (next.soft = near(next.soft + 0.3)));
  when(/\bsharp(er)?\b|\bcrisp(er)?\b|\bclear(er)?\b/, () => (next.soft = near(next.soft - 0.3)));
  when(/\bgrain|\bfilm\b/, () => (next.grain = near(next.grain + 0.35)));
  when(/\b(add|more|another|second)\b/, () => (next.count = Math.min(12, next.count + 1)));
  when(/\b(fewer|less|remove|simpler)\b/, () => (next.count = Math.max(1, next.count - 1)));
  when(/\b(again|different|another version|other)\b/, () => (next.seed = (next.seed * 48271) % 2147483647));
  const said = new Set(words(wish));
  const named = [...said].flatMap((w) => COLORS[w] ?? []);
  if (named.length) {
    next.colors = [...new Set([...named, ...from.colors])].slice(0, 5);
    done = true;
  }
  const form = FORMS.find((f) => FORM_WORDS[f].split(' ').some((w) => said.has(w)) && f !== from.form);
  if (form && !done) {
    next.form = form;
    done = true;
  }
  return done ? { ...next, prompt: from.prompt } : null;
}
export const wantsPicture = (q: string) => /^(please |can you |could you )*(draw|paint|generate|create|make|design|show me)\b.*\b(picture|image|drawing|painting|illustration|wallpaper|poster|background|photo)\b/i.test(q);
export const pictureTopic = (q: string) => /\b(?:of|with|showing|about|for)\s+(.+?)[.!?]*$/i.exec(q)?.[1] ?? q;
