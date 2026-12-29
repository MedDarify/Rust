import { parseCsv } from '../core/table.js';
import type { FileKind } from '../views.js';

const CODE = ['js', 'ts', 'tsx', 'jsx', 'py', 'go', 'rs', 'java', 'rb', 'php', 'c', 'h', 'cpp', 'cs', 'sh', 'sql', 'css', 'html', 'json', 'yaml', 'yml', 'toml', 'xml'];
const DOCS = ['md', 'txt', 'markdown', 'log', 'rst'];
/** Only pictures a browser can show without running anything. An SVG can hold scripts, so it is not one of them. */
const IMAGES: [string, string, (b: Buffer) => boolean][] = [
  ['png', 'image/png', (b) => b.subarray(0, 4).toString('hex') === '89504e47'],
  ['jpg', 'image/jpeg', (b) => b.subarray(0, 3).toString('hex') === 'ffd8ff'],
  ['gif', 'image/gif', (b) => b.subarray(0, 4).toString('latin1') === 'GIF8'],
  ['webp', 'image/webp', (b) => b.subarray(0, 4).toString('latin1') === 'RIFF' && b.subarray(8, 12).toString('latin1') === 'WEBP'],
];

export type Looked = { kind: FileKind; mime: string; text: string | null; note: string };
export const n = (count: number, word: string) => `${count.toLocaleString('en-US')} ${word}${count === 1 ? '' : 's'}`;

/** Finds out what a file is, from its bytes first and its name second. */
export function look(name: string, data: Buffer): Looked {
  const image = IMAGES.find(([, , test]) => test(data));
  if (image) return { kind: 'IMAGE', mime: image[1], text: null, note: 'Uploaded picture' };
  const end = name.toLowerCase().split('.').pop() ?? '';
  const known = end === 'csv' || end === 'tsv' || DOCS.includes(end) || CODE.includes(end);
  let text: string | null = null;
  if (known && !data.includes(0)) {
    try {
      text = new TextDecoder('utf-8', { fatal: true }).decode(data);
    } catch {
      text = new TextDecoder('windows-1252').decode(data);
    }
  }
  if (text === null) return { kind: 'OTHER', mime: 'application/octet-stream', text: null, note: end === 'xlsx' || end === 'xls' ? 'Save it as CSV to ask questions about it' : 'Stored, but Gloam cannot read it' };
  if (end === 'csv' || end === 'tsv') {
    const rows = parseCsv(text);
    if (rows.length > 1 && rows[0].length > 1) return { kind: 'SHEET', mime: 'text/csv', text, note: `${n(rows.length - 1, 'row')}, ${n(rows[0].length, 'column')}` };
  }
  return CODE.includes(end) ? { kind: 'CODE', mime: 'text/plain', text, note: n(text.split('\n').length, 'line') } : { kind: 'DOC', mime: 'text/plain', text, note: n(text.split(/\s+/).filter(Boolean).length, 'word') };
}
/** A name without a path or control characters. */
export const cleanName = (name: string) => name.split(/[/\\]/).pop()!.replace(/[\p{Cc}<>:"|?*]/gu, '').trim().slice(0, 150) || 'file';
