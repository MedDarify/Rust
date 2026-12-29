import "reflect-metadata";
import { Module } from "@nestjs/common";
import { NestFactory } from "@nestjs/core";
import { TypeOrmModule } from "@nestjs/typeorm";
import { Visit } from "./visit.js";
import { VisitsController } from "./visits.controller.js";

@Module({
  imports: [
    TypeOrmModule.forRoot({ type: "postgres", url: process.env.DATABASE_URL, entities: [Visit], extra: { max: 10 } }),
    TypeOrmModule.forFeature([Visit]),
  ],
  controllers: [VisitsController],
})
class AppModule {}

const app = await NestFactory.create(AppModule, { logger: ["error", "warn"] });
app.enableShutdownHooks();
await app.listen(8080, "0.0.0.0");
