/** Reads and works out sums like "15% of 2,400" or "(3 + 4) * 12". Null when it is no sum. */
export function sum(question: string): { said: string; value: number } | null {
  const text = question.toLowerCase().replace(/(\d),(?=\d{3}\b)/g, '$1').replace(/[=?]/g, ' ').replace(/^\s*(what('s| is)|how much is|calculate|compute|work out)\s+/, '').replace(/×/g, '*').replace(/÷/g, '/').replace(/\btimes\b/g, '*').replace(/\bplus\b/g, '+').replace(/\bminus\b/g, '-').replace(/\bdivided by\b/g, '/').trim();
  const part = /^(-?\d+(?:\.\d+)?)\s*(?:%|percent)\s+of\s+[$€£]?(-?\d+(?:\.\d+)?)$/.exec(text);
  if (part) return { said: `${part[1]}% of ${Number(part[2]).toLocaleString('en-US')}`, value: (Number(part[1]) / 100) * Number(part[2]) };
  const bare = text.replace(/[$€£]/g, '');
  if (!/^[\d\s.+\-*/()%^]+$/.test(bare) || !/\d\s*[+\-*/^]\s*[(\d-]/.test(bare)) return null;
  const tokens = bare.match(/\d+(?:\.\d+)?|[+\-*/()%^]/g) ?? [];
  let i = 0;
  const factor = (): number => {
    const t = tokens[i++];
    if (t === '-') return -factor();
    if (t === '(') {
      const v = expression();
      if (tokens[i++] !== ')') return NaN;
      return percent(v);
    }
    return t && /^\d/.test(t) ? percent(Number(t)) : NaN;
  };
  const percent = (v: number) => (tokens[i] === '%' ? (i++, v / 100) : v);
  const power = (): number => {
    const v = factor();
    return tokens[i] === '^' ? (i++, v ** power()) : v;
  };
  const term = () => {
    let v = power();
    while (tokens[i] === '*' || tokens[i] === '/') v = tokens[i++] === '*' ? v * power() : v / power();
    return v;
  };
  const expression = (): number => {
    let v = term();
    while (tokens[i] === '+' || tokens[i] === '-') v = tokens[i++] === '+' ? v + term() : v - term();
    return v;
  };
  const value = expression();
  return i === tokens.length && Number.isFinite(value) ? { said: tokens.join(' ').replace(/\( /g, '(').replace(/ \)/g, ')'), value } : null;
}
