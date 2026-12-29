import { type ArgumentsHost, Catch, type ExceptionFilter, HttpException, Logger, ParseUUIDPipe, StandardSchemaValidationPipe } from '@nestjs/common';
import type { Response } from 'express';
import { httpStatus, isCallError, isDown } from '../common/problem.js';

/** Checks every body and query against its schema, and answers with the first problem it finds. */
export const validation = new StandardSchemaValidationPipe({
  exceptionFactory: ([issue]) => {
    const first = issue.path?.[0];
    return new HttpException({ message: issue.message, field: first === undefined ? undefined : String(typeof first === 'object' ? first.key : first) }, 422);
  },
});
/** Ids in addresses. A broken one simply doesn't exist. */
export const Uuid = new ParseUUIDPipe({ exceptionFactory: () => new HttpException({ message: "This page doesn't exist." }, 404) });

/** Turns every failure, also those of the services behind, into the same small answer. */
@Catch()
export class ProblemFilter implements ExceptionFilter {
  private readonly log = new Logger('Error');
  catch(error: unknown, host: ArgumentsHost) {
    const res = host.switchToHttp().getResponse<Response>();
    if (res.headersSent) return;
    if (isCallError(error)) {
      const status = httpStatus(error.code);
      if (isDown(error)) {
        this.log.warn(error.details);
        res.status(status).json({ message: 'A part of Kerf does not answer at the moment. Try again shortly.' });
      } else if (status === 500) {
        this.log.error(error.details);
        res.status(500).json({ message: 'Something went wrong on the server. Try again in a moment.' });
      } else res.status(status).json({ message: error.details, field: error.metadata?.get('x-field')[0]?.toString() });
      return;
    }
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
