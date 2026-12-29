import { type ArgumentsHost, Catch, type ExceptionFilter, HttpException, Logger, ParseUUIDPipe, type PipeTransform } from '@nestjs/common';
import type { Response } from 'express';
import type { z } from 'zod';

/** An error the person can do something about. `field` is the form field it belongs to. */
export class Problem extends HttpException {
  constructor(status: number, message: string, field?: string) {
    super({ message, field }, status);
  }
}
export const wrong = (message: string, field?: string) => new Problem(422, message, field);
export const clash = (message: string, field?: string) => new Problem(409, message, field);
export const missing = (what: string) => new Problem(404, `This ${what} doesn't exist, or it was removed.`);

/** Checks a request against a schema and answers with the first problem it finds. */
export class Check<T extends z.ZodType> implements PipeTransform<unknown, z.infer<T>> {
  constructor(private readonly schema: T) {}
  transform(value: unknown) {
    const result = this.schema.safeParse(value ?? {});
    if (result.success) return result.data;
    const [issue] = result.error.issues;
    throw wrong(issue.message, issue.path.length ? String(issue.path[0]) : undefined);
  }
}

/** Ids in addresses. A broken one simply doesn't exist. */
export const Uuid = new ParseUUIDPipe({ exceptionFactory: () => missing('page') });

@Catch()
export class ProblemFilter implements ExceptionFilter {
  private readonly log = new Logger('Error');
  catch(error: unknown, host: ArgumentsHost) {
    const res = host.switchToHttp().getResponse<Response>();
    if (res.headersSent) return;
    if (error instanceof HttpException) {
      const body = error.getResponse();
      const { message, field } = typeof body === 'string' ? { message: body, field: undefined } : (body as { message: string | string[]; field?: string });
      res.status(error.getStatus()).json({ message: Array.isArray(message) ? message[0] : message, field });
      return;
    }
    // Problems of the body parser, such as broken JSON or a body that is too big.
    const status = (error as { status?: number }).status;
    if (status && status >= 400 && status < 500) {
      res.status(status).json({ message: 'The request could not be read.' });
      return;
    }
    this.log.error(error instanceof Error ? error.stack : error);
    res.status(500).json({ message: 'Something went wrong on the server. Try again in a moment.' });
  }
}
