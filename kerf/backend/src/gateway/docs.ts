import type { INestApplication } from '@nestjs/common';
import { ApiResponse, DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import protobuf from 'protobufjs';
import { loader, NAMES, protoOf } from '../common/services.js';
import { COOKIE } from './access.js';

type Schema = { type?: string; format?: string; description?: string; items?: Schema; properties?: Record<string, Schema>; required?: string[]; $ref?: string; allOf?: Schema[] };

const SCALARS: Record<string, Schema> = { string: { type: 'string' }, bool: { type: 'boolean' }, int32: { type: 'integer' }, int64: { type: 'integer', format: 'int64' }, double: { type: 'number' } };

/** "kerf.supply.Item" is called "supply.Item" in the documentation. */
const nameOf = (type: protobuf.Type) => type.fullName.replace(/^\.kerf\./, '');
const ref = (name: string): Schema => ({ $ref: `#/components/schemas/${name}` });

/** The answers are the gRPC messages, so their documentation is read from the .proto files. */
export function messageSchemas() {
  const root = new protobuf.Root();
  root.resolvePath = (_, file) => (file.startsWith('/') ? file : `${loader.includeDirs[0]}/${file}`);
  root.loadSync(NAMES.map(protoOf), { keepCase: false, alternateCommentMode: true });
  root.resolveAll();
  const schemas: Record<string, Schema> = {};
  const visit = (space: protobuf.NamespaceBase) => {
    for (const child of space.nestedArray) {
      if (child instanceof protobuf.Type) {
        const properties: Record<string, Schema> = {};
        for (const f of child.fieldsArray) {
          const one = f.resolvedType instanceof protobuf.Type ? ref(nameOf(f.resolvedType)) : (SCALARS[f.type] ?? { type: 'string' });
          const field: Schema = f.repeated ? { type: 'array', items: one } : one;
          properties[f.name] = f.comment ? (field.$ref ? { allOf: [field], description: f.comment } : { ...field, description: f.comment }) : field;
        }
        const required = child.fieldsArray.filter((f) => !f.partOf && !(f.resolvedType && !f.repeated)).map((f) => f.name);
        schemas[nameOf(child)] = { type: 'object', properties, ...(child.comment && { description: child.comment }), ...(required.length && { required }) };
      } else if (child instanceof protobuf.Namespace) visit(child);
    }
  };
  visit(root);
  schemas.Problem = { type: 'object', description: 'What went wrong, in words for a person.', properties: { message: { type: 'string' }, field: { type: 'string', description: 'The field of the form it is about' } }, required: ['message'] };
  return schemas;
}

/** Says which message a route answers with. */
export const Answers = (message: string, status = 200) => ApiResponse({ status, schema: ref(message) as never });

export function serveDocs(app: INestApplication) {
  const config = new DocumentBuilder()
    .setTitle('Kerf API')
    .setDescription('The gateway of Kerf. It checks who you are, then asks the services behind it over gRPC.\n\nMoney is a whole number of cents. A moment is an ISO 8601 string in UTC, a day is "2026-12-26".\n\nTo try things here, sign in with **POST /api/auth/login** first. The browser keeps the cookie.')
    .setVersion('1.0')
    .addCookieAuth(COOKIE)
    .addSecurityRequirements('cookie')
    .addGlobalResponse({ status: 'default', description: 'A problem', schema: ref('Problem') as never })
    .build();
  SwaggerModule.setup('api/docs', app, () => {
    const document = SwaggerModule.createDocument(app, config, { operationIdFactory: (controller, method) => `${controller.replace('Controller', '')}_${method}` });
    document.components = { ...document.components, schemas: { ...document.components?.schemas, ...(messageSchemas() as never as object) } };
    return document;
  }, { jsonDocumentUrl: 'api/openapi.json', customSiteTitle: 'Kerf API', swaggerOptions: { persistAuthorization: true, docExpansion: 'none', tagsSorter: 'alpha' } });
}
