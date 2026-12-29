// npm run migration -- supply AddShelves
// Compares the entities of one service with its database and writes the difference as a migration.
import { execFileSync } from 'node:child_process';
import { readdirSync, writeFileSync } from 'node:fs';

const [service, name] = process.argv.slice(2);
if (!service || !name) throw new Error('Usage: npm run migration -- <service> <Name>');
const run = (...args) => execFileSync(process.execPath, args, { stdio: 'inherit' });
run('node_modules/@nestjs/cli/bin/nest.js', 'build');
run('node_modules/typeorm/cli.js', 'migration:generate', '-d', `dist/${service}/data-source.js`, '--esm', `src/${service}/migrations/${name}`);
const files = readdirSync(`src/${service}/migrations`).filter((f) => /^\d+-/.test(f)).sort();
const classOf = (f) => f.replace(/^(\d+)-(.+)\.ts$/, (_, time, n) => n + time);
writeFileSync(`src/${service}/migrations/index.ts`, `${files.map((f) => `import { ${classOf(f)} } from './${f.replace('.ts', '.js')}';`).join('\n')}\n\nexport const migrations = [${files.map(classOf).join(', ')}];\n`);
