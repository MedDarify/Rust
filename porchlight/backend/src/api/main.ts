import "reflect-metadata";
import { Logger } from "@nestjs/common";
import { NestFactory } from "@nestjs/core";
import type { MicroserviceOptions } from "@nestjs/microservices";
import type { NestExpressApplication } from "@nestjs/platform-express";
import { createTopics, listener } from "../shared/kafka.js";
import { AppModule } from "./app.module.js";
import { serveDocs } from "./common/docs.js";

if (!process.env.DATABASE_URL)
    throw new Error("DATABASE_URL is missing. See .env.example.");
const log = new Logger("Porchlight");
try {
    await createTopics("api");
    const app = await NestFactory.create<NestExpressApplication>(AppModule, {
        logger: ["error", "warn", "log"],
    });
    app.connectMicroservice<MicroserviceOptions>(listener("api"));
    app.setGlobalPrefix("api");
    app.disable("x-powered-by");
    app.set("etag", false);
    app.set("trust proxy", "loopback, linklocal, uniquelocal");
    app.useBodyParser("json", { limit: "256kb" });
    app.use(
        (
            _req: unknown,
            res: { setHeader: (name: string, value: string) => void },
            next: () => void,
        ) => {
            res.setHeader("Cache-Control", "no-store");
            res.setHeader("X-Content-Type-Options", "nosniff");
            next();
        },
    );
    serveDocs(app);
    app.enableShutdownHooks();
    await app.startAllMicroservices();
    const port = Number(process.env.PORT ?? 4900);
    await app.listen(port, "0.0.0.0");
    log.log(`Listening on port ${port}. Documentation: /api/docs`);
} catch (error) {
    log.error(
        `Could not start: ${error instanceof Error ? error.message : String(error)}`,
    );
    process.exit(1);
}