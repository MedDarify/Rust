import type { INestApplication } from '@nestjs/common';
import { ApiBody, DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { z } from 'zod';
import { COOKIE } from './access.js';

/** Shows the body of a route in the documentation. It is the same schema that checks the request. */
export const Takes = (schema: z.ZodType) => ApiBody({ schema: z.toJSONSchema(schema, { io: 'input', target: 'openapi-3.0', unrepresentable: 'any' }) as never });

export function serveDocs(app: INestApplication) {
  const config = new DocumentBuilder()
    .setTitle('Porchlight API')
    .setDescription('The REST API of Porchlight. Every answer is JSON. The two routes that end with **live** stay open and send news as server-sent events.\n\nMost changes also become a message in Kafka. The messages are described in `backend/src/shared/events.ts`.\n\nA moment is an ISO 8601 string in UTC. The types of the answers are in `backend/src/views.ts`.\n\nTo try things here, sign in with **POST /api/auth/login** first. The browser keeps the cookie.')
    .setVersion('1.0')
    .addCookieAuth(COOKIE)
    .addSecurityRequirements('cookie')
    .addGlobalResponse({ status: 'default', description: 'A problem, in words for a person', schema: { type: 'object', required: ['message'], properties: { message: { type: 'string' }, field: { type: 'string', description: 'The field of the form it is about' } } } })
    .build();
  SwaggerModule.setup('api/docs', app, () => SwaggerModule.createDocument(app, config, { operationIdFactory: (controller, method) => `${controller.replace('Controller', '')}_${method}` }), {
    jsonDocumentUrl: 'api/openapi.json',
    customSiteTitle: 'Porchlight API',
    swaggerOptions: { persistAuthorization: true, docExpansion: 'none', tagsSorter: 'alpha' },
  });
}
