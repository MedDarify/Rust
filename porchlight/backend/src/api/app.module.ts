import { Global, Module } from "@nestjs/common";
import { APP_FILTER, APP_GUARD } from "@nestjs/core";
import { ClientsModule, Transport } from "@nestjs/microservices";
import { TypeOrmModule } from "@nestjs/typeorm";
import { asker, Bus } from "../shared/kafka.js";
import { AuthController, MeController } from "./auth/auth.controller.js";
import { AuthService } from "./auth/auth.service.js";
import {
  CalendarController,
  VisitLinkController,
} from "./calendar/calendar.controller.js";
import { CalendarService } from "./calendar/calendar.service.js";
import { AccessGuard } from "./common/access.js";
import { ProblemFilter } from "./common/problem.js";
import { options } from "./data-source.js";
import { Desk } from "./desk/desk.js";
import { Live } from "./desk/live.js";
import { Relay } from "./desk/relay.js";
import { ASKER, Asking } from "./home/asking.js";
import { HomeController, HomeService } from "./home/home.js";
import { Watcher } from "./home/watcher.js";
import { InboxController } from "./inbox.controller.js";
import { PeopleController } from "./people/people.controller.js";
import { PeopleService } from "./people/people.service.js";
import { SampleService } from "./sample/sample.service.js";
import { ShopController, ShopService } from "./shop/shop.js";
import { PracticeController, PracticeService } from "./talks/practice.js";
import {
  TalksController,
  VisitorController,
} from "./talks/talks.controller.js";
import { TalksService } from "./talks/talks.service.js";
import { AnswersService } from "./team/answers.service.js";
import { KnowledgeService } from "./team/knowledge.service.js";
import { AnswersController, TeamController, TeamService } from "./team/team.js";

/** The database with its outbox, the way to Kafka, and what the helpers may know. Every other part needs them. */
@Global()
@Module({
  providers: [
    { provide: Bus, useFactory: () => new Bus("api") },
    Live,
    Relay,
    Desk,
    KnowledgeService,
  ],
  exports: [Bus, Live, Relay, Desk, KnowledgeService],
})
class DeskModule { }
@Module({
  controllers: [AuthController, MeController],
  providers: [AuthService],
})
class AuthModule { }
@Module({ controllers: [ShopController], providers: [ShopService] })
class ShopModule { }
@Module({
  controllers: [PeopleController],
  providers: [PeopleService],
  exports: [PeopleService],
})
class PeopleModule { }
@Module({
  controllers: [CalendarController, VisitLinkController],
  providers: [CalendarService],
  exports: [CalendarService],
})
class CalendarModule { }
@Module({
  controllers: [TeamController, AnswersController],
  providers: [TeamService, AnswersService],
  exports: [AnswersService],
})
class TeamModule { }
@Module({
  imports: [PeopleModule, CalendarModule, TeamModule],
  controllers: [
    TalksController,
    VisitorController,
    PracticeController,
    InboxController,
  ],
  providers: [TalksService, PracticeService],
})
class TalksModule { }
@Module({
  imports: [
    ClientsModule.register([
      { name: ASKER, transport: Transport.KAFKA, options: asker("api") },
    ]),
  ],
  controllers: [HomeController],
  providers: [HomeService, Asking, Watcher],
})
class HomeModule { }
@Module({ providers: [SampleService] })
class SampleModule { }

@Module({
  imports: [
    TypeOrmModule.forRoot({ ...options, retryAttempts: 5 }),
    DeskModule,
    SampleModule,
    AuthModule,
    ShopModule,
    PeopleModule,
    CalendarModule,
    TeamModule,
    TalksModule,
    HomeModule,
  ],
  providers: [
    { provide: APP_GUARD, useClass: AccessGuard },
    { provide: APP_FILTER, useClass: ProblemFilter },
  ],
})
export class AppModule { }
