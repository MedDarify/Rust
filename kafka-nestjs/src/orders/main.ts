import "reflect-metadata";
import { Logger, ValidationPipe } from "@nestjs/common";
import { NestFactory } from "@nestjs/core";
import { consumer, createTopics } from "../shared/kafka.js";
import { OrdersModule } from "./orders.module.js";

await createTopics("orders");

// This service does both: it answers HTTP and it listens to Kafka.
const app = await NestFactory.create(OrdersModule, {
  logger: ["log", "warn", "error"],
});
app.useGlobalPipes(new ValidationPipe({ whitelist: true }));
app.enableShutdownHooks();
app.connectMicroservice(consumer("orders"));
await app.startAllMicroservices();

const port = Number(process.env.PORT ?? 4800);
await app.listen(port);
new Logger("Orders").log(`Ready on http://localhost:${port}/orders`);
