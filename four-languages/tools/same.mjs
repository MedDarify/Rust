// node tools/same.mjs   Asks all four services the same questions. They must give the same answers.
const ports = { nest: 5101, java: 5102, go: 5103, rust: 5104 };

const post = (body) => (at) =>
  fetch(at + '/visits', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: typeof body === 'string' ? body : JSON.stringify(body) });
const get = (path) => (at) => fetch(at + path);

// A day of its own for every run, so the test can run again.
const day = new Date(Date.UTC(2100, 0, 1) + Math.floor(Math.random() * 300_000) * 86_400_000).toISOString().slice(0, 10);
const fine = { day, slot: 3, name: '  Ona Vance ' };
const isVisit = (v, i) => v.slot === i && v.day === '2026-01-05' && typeof v.name === 'string' && v.id && Object.keys(v).length === 4;

const steps = [
  ['health', get('/health'), 200, (b) => b.ok === true],
  ['a day with 16 visits', get('/visits?day=2026-01-05'), 200, (b) => b.length === 16 && b.every(isVisit)],
  ['an empty day', get('/visits?day=2040-01-05'), 200, (b) => Array.isArray(b) && !b.length],
  ['a wrong day', get('/visits?day=soon'), 400],
  ['a booking', post(fine), 201, (b) => b.day === day && b.slot === 3 && b.name === 'Ona Vance' && Number(b.id) > 0],
  ['the same time again', post(fine), 409, (b) => b.message === 'This time is taken.'],
  ['no name', post({ ...fine, slot: 4, name: ' ' }), 400],
  ['slot 16', post({ ...fine, slot: 16 }), 400],
  ['a name with 81 letters', post({ ...fine, slot: 5, name: 'x'.repeat(81) }), 400],
  ['no slot', post({ day, name: 'Ona' }), 400],
  ['not JSON', post('{'), 400],
];

let bad = 0;
for (const [name, port] of Object.entries(ports)) {
  for (const [what, ask, status, isRight = () => true] of steps) {
    let got = 'no answer', ok = false;
    try {
      const answer = await ask(`http://127.0.0.1:${port}`);
      const text = await answer.text();
      got = `${answer.status} ${text.slice(0, 200)}`;
      ok = answer.status === status && (status === 400 || isRight(JSON.parse(text)));
    } catch (error) {
      got += ` (${error.cause?.code ?? error.message})`;
    }
    if (!ok) {
      bad++;
      console.log(`BAD  ${name}, ${what}: ${got}`);
    }
  }
}
console.log(bad ? `${bad} wrong answers` : `All four give the same ${steps.length} answers.`);
process.exitCode = bad ? 1 : 0;
