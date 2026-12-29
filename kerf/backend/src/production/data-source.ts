import { Counter } from '../common/counter.js';
import { databaseOptions, forCli } from '../common/database.js';
import { Outbox } from '../common/outbox.js';
import { Downtime, Inspection, Ncr, Operation, Routing, ShiftLog, Ticket, WorkCenter, WorkOrder } from './entities.js';
import { migrations } from './migrations/index.js';

export const options = databaseOptions([WorkCenter, Routing, WorkOrder, Operation, Downtime, ShiftLog, Inspection, Ncr, Ticket, Counter, Outbox], migrations);
export default forCli(options);
