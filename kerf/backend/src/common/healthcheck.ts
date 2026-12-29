/** Docker runs this in every container. It ends with 0 when the service is well. */
import { credentials, makeGenericClientConstructor } from '@grpc/grpc-js';
import { service } from 'grpc-health-check';
import { portOf, type ServiceName } from './services.js';

const name = process.env.SERVICE_NAME ?? '';
if (name === 'gateway') {
  const ok = await fetch(`http://127.0.0.1:${process.env.PORT ?? 4300}/api/health`).then((r) => r.ok, () => false);
  process.exit(ok ? 0 : 1);
}
const Health = makeGenericClientConstructor(service as never, 'Health');
const client = new Health(`127.0.0.1:${portOf(name as ServiceName)}`, credentials.createInsecure()) as unknown as { check: (q: object, o: object, done: (e: Error | null, a?: { status: string | number }) => void) => void };
client.check({ service: '' }, { deadline: Date.now() + 3000 }, (error, answer) => process.exit(!error && (answer?.status === 'SERVING' || answer?.status === 1) ? 0 : 1));
