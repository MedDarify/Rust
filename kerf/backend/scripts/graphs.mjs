// npm run graphs: asks NestJS how the modules of each service hang together, and draws it into ../docs/modules.md.
// The JSON files next to it can be opened at https://devtools.nestjs.com too.
import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';

const out = new URL('../../docs/', import.meta.url);
mkdirSync(new URL('graphs/', out), { recursive: true });
execFileSync(process.execPath, ['node_modules/@nestjs/cli/bin/nest.js', 'build'], { stdio: 'inherit' });
const names = ['gateway', 'identity', 'production', 'supply', 'sales', 'agents'];
const parts = names.map((name) => {
  const file = new URL(`graphs/${name}.json`, out);
  // Nothing connects: the address below is only there because every service asks for one.
  execFileSync(process.execPath, [`dist/${name}/main.js`], { env: { ...process.env, GRAPH_FILE: file.pathname, SERVICE_NAME: name, DATABASE_URL: 'postgres://nobody@localhost/none' }, stdio: ['ignore', 'ignore', 'inherit'] });
  const graph = JSON.parse(readFileSync(file, 'utf8'));
  const nodes = Object.values(graph.nodes);
  // Kerf's own parts only, without what NestJS and Observe bring along.
  const home = (n) => graph.nodes[n.parent]?.label ?? '';
  const own = nodes.filter((n) => !/Observe|Internal|Discovery|Devtools|Tracer/.test(home(n)) && ['controller', 'provider', 'injectable'].includes(n.metadata?.type) && /(Controller|Service|Relay|Guard|Filter|Peers|DataSource)$/.test(n.label));
  const kept = new Map(own.map((n) => [n.id, n]));
  const lines = new Set();
  for (const e of Object.values(graph.edges)) if (e.metadata?.type === 'class-to-class' && kept.has(e.source) && kept.has(e.target) && e.source !== e.target) lines.add(`  ${kept.get(e.source).label} --> ${kept.get(e.target).label}`);
  const shapes = [...new Set(own.map((n) => (n.metadata.type === 'controller' ? `  ${n.label}([${n.label}])` : `  ${n.label}`)))];
  console.log(`${name}: ${nodes.length} nodes, ${own.length} drawn`);
  return `## ${name[0].toUpperCase()}${name.slice(1)}\n\n\`\`\`mermaid\nflowchart LR\n${[...shapes, ...[...lines].sort((a, b) => a.localeCompare(b, 'en'))].join('\n')}\n\`\`\`\n`;
});
writeFileSync(new URL('modules.md', out), `# What is inside each service\n\nMade by \`npm run graphs\` from the graph NestJS keeps of itself. Round boxes answer calls, and an arrow means "uses".\n\n${parts.join('\n')}`);
