import type { Face } from '../views.js';
import { random } from './random.js';

/** Everybody gets a drawn face. The same name always gets the same one. */
export function faceOf(name: string): Face {
  const r = random(`face:${name.toLowerCase()}`);
  return { skin: r.int(0, 5), hair: r.int(0, 6), style: r.int(0, 7), shirt: r.int(0, 7), extra: r.int(0, 5), back: r.int(0, 5) };
}
