import { join } from 'node:path';

const protos = join(import.meta.dirname, '../../proto');
export const NAMES = ['identity', 'production', 'supply', 'sales', 'agents'] as const;
export type ServiceName = (typeof NAMES)[number];
const PORTS: Record<ServiceName, number> = { identity: 5001, production: 5002, supply: 5003, sales: 5004, agents: 5005 };

/** SUPPLY_URL=supply:5003 in Docker, localhost:5003 on your own machine. */
export const urlOf = (name: ServiceName) => process.env[`${name.toUpperCase()}_URL`] ?? `localhost:${PORTS[name]}`;
export const portOf = (name: ServiceName) => Number(process.env.GRPC_PORT ?? PORTS[name]);
export const protoOf = (name: ServiceName) => join(protos, 'kerf', `${name}.proto`);
/** longs: cents fit in a number. arrays and defaults: no "undefined" for an empty list or a zero. */
export const loader = { includeDirs: [protos], longs: Number, enums: String, arrays: true, defaults: true, keepCase: false };
