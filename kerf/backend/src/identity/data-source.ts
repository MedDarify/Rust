import { databaseOptions, forCli } from '../common/database.js';
import { Activity, Company, Invite, Session, User } from './entities.js';
import { migrations } from './migrations/index.js';

export const options = databaseOptions([Company, User, Session, Invite, Activity], migrations);
export default forCli(options);
