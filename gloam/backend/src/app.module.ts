import { Global, Module } from "@nestjs/common";
import { APP_FILTER, APP_GUARD } from "@nestjs/core";
import { TypeOrmModule } from "@nestjs/typeorm";
import { AgentsController } from "./agents/agents.controller.js";
import { AgentsService } from "./agents/agents.service.js";
import { RunnerService } from "./agents/runner.service.js";
import { AuthController, MeController } from "./auth/auth.controller.js";
import { AuthService } from "./auth/auth.service.js";
import { ChatsController } from "./chats/chats.controller.js";
import { ChatsService } from "./chats/chats.service.js";
import { AccessGuard } from "./common/access.js";
import { ProblemFilter } from "./common/problem.js";
import { WorkspaceService } from "./common/workspace.service.js";
import { options } from "./data-source.js";
import { DocsController } from "./docs/docs.controller.js";
import { DocsService } from "./docs/docs.service.js";
import { EngineService } from "./engine/engine.service.js";
import { HomeController, HomeService } from "./home/home.js";
import { LibraryController } from "./library/library.controller.js";
import { LibraryService } from "./library/library.service.js";
import { MailController, MailService } from "./mail/mail.js";
import { PeopleController } from "./people/people.controller.js";
import { PeopleService } from "./people/people.service.js";
import { ProjectsController, ProjectsService } from "./projects/projects.js";
import { SampleService } from "./sample/sample.service.js";
import { UsageController, UsageService } from "./usage/usage.js";

@Global()
@Module({
  providers: [WorkspaceService, EngineService],
  exports: [WorkspaceService, EngineService],
})
class CommonModule {}
@Module({
  controllers: [AuthController, MeController],
  providers: [AuthService],
})
class AuthModule {}
@Module({ controllers: [PeopleController], providers: [PeopleService] })
class PeopleModule {}
@Module({
  controllers: [ChatsController],
  providers: [ChatsService],
  exports: [ChatsService],
})
class ChatsModule {}
@Module({
  controllers: [LibraryController],
  providers: [LibraryService],
  exports: [LibraryService],
})
class LibraryModule {}
@Module({
  controllers: [DocsController],
  providers: [DocsService],
  exports: [DocsService],
})
class DocsModule {}
@Module({
  imports: [ChatsModule],
  controllers: [ProjectsController],
  providers: [ProjectsService],
})
class ProjectsModule {}
@Module({ controllers: [MailController], providers: [MailService] })
class MailModule {}
@Module({
  imports: [ChatsModule, DocsModule],
  controllers: [AgentsController],
  providers: [AgentsService, RunnerService],
  exports: [RunnerService],
})
class AgentsModule {}
@Module({
  imports: [LibraryModule],
  controllers: [UsageController],
  providers: [UsageService],
})
class UsageModule {}
@Module({ controllers: [HomeController], providers: [HomeService] })
class HomeModule {}
@Module({
  imports: [ChatsModule, DocsModule, AgentsModule],
  providers: [SampleService],
})
class SampleModule {}

@Module({
  imports: [
    TypeOrmModule.forRoot({ ...options, retryAttempts: 5 }),
    CommonModule,
    SampleModule,
    AuthModule,
    PeopleModule,
    ChatsModule,
    LibraryModule,
    DocsModule,
    ProjectsModule,
    MailModule,
    AgentsModule,
    UsageModule,
    HomeModule,
  ],
  providers: [
    { provide: APP_GUARD, useClass: AccessGuard },
    { provide: APP_FILTER, useClass: ProblemFilter },
  ],
})
export class AppModule {}
