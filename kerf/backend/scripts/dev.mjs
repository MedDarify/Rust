// npm run start:dev: builds, then runs all six services on this computer. Ctrl+C stops them.
// npm run start:dev -- --devtools also opens NestJS Devtools for each of them, on ports 8000 to 8005.
import { execFileSync, spawn } from 'node:child_process';
import { existsSync } from 'node:fs';

if (existsSync('../.env')) process.loadEnvFile('../.env');
const devtools = process.argv.includes('--devtools');
if (!process.argv.includes('--no-build')) execFileSync(process.execPath, ['node_modules/@nestjs/cli/bin/nest.js', 'build'], { stdio: 'inherit' });
const names = ['gateway', 'identity', 'production', 'supply', 'sales', 'agents'];
const db = `postgres://kerf:${process.env.POSTGRES_PASSWORD}@localhost:${process.env.DB_PORT ?? 5435}`;
const children = names.map((name, i) => {
  const child = spawn(process.execPath, ['--enable-source-maps', '--import', './dist/common/tracing.js', `dist/${name}/main.js`], {
    env: { ...process.env, NODE_ENV: 'development', SERVICE_NAME: name, OTEL_SERVICE_NAME: `kerf-${name}`, DATABASE_URL: `${db}/kerf_${name}`, PORT: process.env.API_PORT ?? '4300', JAEGER_URL: `http://localhost:${process.env.JAEGER_PORT ?? 16686}`, DEVTOOLS: String(devtools), DEVTOOLS_PORT: String(8000 + i) },
    stdio: 'inherit',
  });
  child.on('exit', (code) => code && console.error(`${name} stopped with code ${code}`));
  return child;
});
if (devtools) console.log(`Devtools: open https://devtools.nestjs.com and pick a port. ${names.map((n, i) => `${n} ${8000 + i}`).join(', ')}`);
for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, () => children.forEach((c) => c.kill('SIGTERM')));
