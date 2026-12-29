import 'reflect-metadata';
import type { Metadata, Server } from '@grpc/grpc-js';
import type { PackageDefinition } from '@grpc/proto-loader';
import { ReflectionService } from '@grpc/reflection';
import { type CallHandler, type ExecutionContext, Injectable, Logger, type NestInterceptor } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { GrpcExceptionFilter, type MicroserviceOptions, RpcException, Transport } from '@nestjs/microservices';
import { HealthImplementation } from 'grpc-health-check';
import { catchError, Observable, throwError } from 'rxjs';
import { DataSource } from 'typeorm';
import { fromMetadata, inCall } from './context.js';
import { factoryOptions, saveGraph } from './observe.js';
import { isCallError, signedOut } from './problem.js';
import { loader, portOf, protoOf, type ServiceName } from './services.js';

/** Refuses strangers, and runs the method as the person who asked. */
@Injectable()
export class CallInterceptor implements NestInterceptor {
  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    const who = fromMetadata(context.switchToRpc().getContext<Metadata>());
    if (!who) return throwError(() => signedOut('Only the services of Kerf may call this.'));
    return new Observable((subscriber) => inCall(who, () => next.handle().subscribe(subscriber))).pipe(
      // An answer such as "not enough steel" from the next service is an answer for our caller too.
      catchError((e: unknown) => throwError(() => (isCallError(e) && !(e instanceof RpcException) ? new RpcException({ code: e.code, message: e.details, metadata: e.metadata }) : e))),
    );
  }
}

/** Starts one gRPC service with health checks and reflection. */
export async function boot(name: ServiceName, module: object) {
  if (!process.env.DATABASE_URL) throw new Error('DATABASE_URL is missing. See .env.example.');
  const health = new HealthImplementation({ '': 'NOT_SERVING' });
  const app = await NestFactory.createMicroservice<MicroserviceOptions>(module as never, {
    ...factoryOptions(),
    transport: Transport.GRPC,
    options: {
      package: `kerf.${name}`,
      protoPath: protoOf(name),
      loader,
      url: `0.0.0.0:${portOf(name)}`,
      gracefulShutdown: true,
      gracePeriod: 4000,
      onLoadPackageDefinition: (definition: PackageDefinition, server: Server) => {
        new ReflectionService(definition).addToServer(server);
        health.addToServer(server);
      },
    },
  });
  saveGraph(app);
  app.useGlobalFilters(new GrpcExceptionFilter());
  app.useGlobalInterceptors(new CallInterceptor());
  app.enableShutdownHooks();
  await app.listen();
  const db = app.get(DataSource);
  const beat = () =>
    db.query('SELECT 1').then(
      () => health.setStatus('', 'SERVING'),
      () => health.setStatus('', 'NOT_SERVING'),
    );
  await beat();
  setInterval(() => void beat(), 5000).unref();
  new Logger('Kerf').log(`${name} listens on port ${portOf(name)}`);
}
