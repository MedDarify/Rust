import "reflect-metadata";
import { Logger } from "@nestjs/common";
import { NestFactory } from "@nestjs/core";
import { consumer, createTopics } from "../shared/kafka.js";
import { NotificationsModule } from "./notifications.module.js";

await createTopics("notifications");

const app = await NestFactory.createMicroservice(NotificationsModule, {
  ...consumer("notifications"),
  logger: ["log", "warn", "error"],
});
app.enableShutdownHooks();
await app.listen();
new Logger("Notifications").log("Ready, waiting for news");
