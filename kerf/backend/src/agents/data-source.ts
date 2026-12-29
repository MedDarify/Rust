import { databaseOptions, forCli } from '../common/database.js';
import { Outbox } from '../common/outbox.js';
import { Agent, Suggestion } from './entities.js';
import { migrations } from './migrations/index.js';

export const options = databaseOptions([Agent, Suggestion, Outbox], migrations);
export default forCli(options);
