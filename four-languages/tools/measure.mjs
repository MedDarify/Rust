// node tools/measure.mjs   Measures the four services, one at a time, and writes results.json. It takes about ten minutes.
// "docker compose build" has to run first. To try it out quickly: ROUNDS=1 STARTS=1 node tools/measure.mjs
import { execFileSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const here = fileURLToPath(new URL('..', import.meta.url));
const STARTS = Number(process.env.STARTS ?? 10), ROUNDS = Number(process.env.ROUNDS ?? 12);
const run = (command, ...args) => execFileSync(command, args, { cwd: here, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], maxBuffer: 1e8 }).trim();
const docker = (...args) => run('docker', ...args);
const sleep = (ms) => new Promise((done) => setTimeout(done, ms));

const names = ['nest', 'go', 'java', 'rust'];
const program = { nest: ['node', 'dist/main.js'], go: ['visits'], java: ['java', '-XX:SharedArchiveFile=visits.jsa', '-jar', 'visits.jar'], rust: ['visits'] };
const url = (n) => (n === 'java' ? 'jdbc:postgresql://db:5432/java?user=postgres&password=four' : `postgres://postgres:four@db:5432/${n}?sslmode=disable`);
const image = (n) => 'four-languages-' + n;
const network = ['--network', 'four-languages_default'];
const limits = [...network, '--cpus', '1', '--memory', '512m'];
const memory = (n) => {
  const [, value, unit] = /^([\d.]+)(\w+)/.exec(docker('stats', '--no-stream', '--format', '{{.MemUsage}}', 'measure-' + n));
  return value * { B: 1 / 1048576, KiB: 1 / 1024, MiB: 1, GiB: 1024 }[unit];
};
/** The size of all files in the image, in bytes. */
const size = (n) => Number(run('sh', '-c', `id=$(docker create ${image(n)}); docker export $id | wc -c; docker rm $id > /dev/null`));

// Only the database stays, so nothing else needs the processors.
docker('compose', 'stop', ...names);
docker('compose', 'up', '-d', '--wait', 'db');
docker('run', '--rm', '-v', here + 'tools:/tools', '-w', '/tools', '-e', 'CGO_ENABLED=0', 'golang:1.27.5-alpine', 'go', 'build', '-ldflags=-s -w', '-o', 'start', 'start.go');
const out = Object.fromEntries(names.map((n) => [n, { start: [], size: size(n) }]));
const save = () => writeFileSync(here + 'results.json', JSON.stringify(out, null, 1) + '\n');

// How long it takes from the start of the program to its first answer. The services take turns in being first.
for (let i = 0; i <= STARTS; i++) {
  for (const n of names.map((_, k) => names[(k + i) % 4])) {
    const ms = Number(docker('run', '--rm', ...limits, '-v', here + 'tools/start:/start:ro', '-e', 'DATABASE_URL=' + url(n), '--entrypoint', '/start', image(n), ...program[n]));
    // The very first one only fills the file cache.
    if (i) out[n].start.push(ms);
  }
}
for (const n of names) console.log(n, 'starts in', out[n].start.map(Math.round).join(', '), 'ms');
save();

// Speed and memory. Java needs more than a minute until its code is compiled, so the speed is written down every ten seconds.
for (const n of names) {
  docker('compose', 'exec', '-T', 'db', 'psql', '-q', '-U', 'postgres', n, '-c', "DELETE FROM visits WHERE day > '2026-12-31'", '-c', 'VACUUM ANALYZE visits');
  docker('run', '-d', '--name', 'measure-' + n, ...limits, '-e', 'DATABASE_URL=' + url(n), image(n));
  try {
    await sleep(7000);
    const idle = memory(n), rounds = [];
    for (let i = 0; i < ROUNDS; i++) {
      const load = docker('run', '--rm', ...network, '--cpus', '4', '-v', here + 'tools/load.js:/load.js:ro', '-e', 'AT=measure-' + n, '-e', `YEAR=${2030 + i * 60}`, '-e', 'FOR=10s', 'grafana/k6', 'run', '--quiet', '/load.js');
      const round = JSON.parse(load.split('\n').at(-1));
      rounds.push(round);
      console.log(`${n}, second ${i * 10}: ${Math.round(round.perSecond)} answers per second, half of them within ${round.med.toFixed(1)} ms, failed ${round.failed}`);
    }
    out[n] = { ...out[n], idle, busy: memory(n), rounds };
    save();
  } finally {
    docker('rm', '-f', 'measure-' + n);
  }
}
