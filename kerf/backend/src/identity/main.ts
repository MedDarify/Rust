import { Module } from '@nestjs/common';
import { boot } from '../common/boot.js';
import { database } from '../common/database.js';
import { watchers } from '../common/observe.js';
import { options } from './data-source.js';
import { IdentityController } from './identity.controller.js';
import { IdentityService } from './identity.service.js';

@Module({ imports: [...watchers('identity'), database(options)], controllers: [IdentityController], providers: [IdentityService] })
class IdentityModule {}

await boot('identity', IdentityModule);
