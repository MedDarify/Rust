import { Counter } from '../common/counter.js';
import { databaseOptions, forCli } from '../common/database.js';
import { Outbox } from '../common/outbox.js';
import { Customer, Invoice, Order, OrderLine, Payment, Product, Quote } from './entities.js';
import { migrations } from './migrations/index.js';

export const options = databaseOptions([Customer, Product, Quote, Order, OrderLine, Invoice, Payment, Counter, Outbox], migrations);
export default forCli(options);
