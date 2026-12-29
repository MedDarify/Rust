import { Counter } from '../common/counter.js';
import { databaseOptions, forCli } from '../common/database.js';
import { Outbox } from '../common/outbox.js';
import { BomLine, Item, Lot, Movement, PurchaseLine, PurchaseOrder, Reservation, Supplier } from './entities.js';
import { migrations } from './migrations/index.js';

export const options = databaseOptions([Supplier, Item, BomLine, Lot, Movement, Reservation, PurchaseOrder, PurchaseLine, Counter, Outbox], migrations);
export default forCli(options);
