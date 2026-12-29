import { Inject, Injectable, Logger, type OnApplicationBootstrap } from '@nestjs/common';
import { firstValueFrom, timeout } from 'rxjs';
import { ASK_RESULTS, type AskResults } from '../../shared/events.js';
import type { Asker } from '../../shared/kafka.js';
import type { Results } from '../../views.js';
import { Problem } from '../common/problem.js';

const PATIENCE = Number(process.env.RESULTS_TIMEOUT_MS ?? 8000);
export const ASKER = Symbol('asker');

/** Asks the results service. Nest puts a number on the question, and the answer comes back on "results.ask.reply" with the same number. */
@Injectable()
export class Asking implements OnApplicationBootstrap {
  private ready: Promise<unknown> | null = null;
  constructor(@Inject(ASKER) private readonly client: Asker) {}

  onApplicationBootstrap() {
    this.client.subscribeToResponseOf(ASK_RESULTS);
    // Joining the group takes a moment. The pages that need no results do not wait for it.
    this.ready = this.client.connect().catch((e: unknown) => new Logger('Results').warn(String(e)));
  }
  async results(range: AskResults): Promise<Results> {
    await this.ready;
    try {
      return await firstValueFrom(this.client.send<Results>(ASK_RESULTS, range).pipe(timeout(PATIENCE)));
    } catch {
      throw new Problem(503, 'The results service does not answer right now. Try again in a moment.');
    }
  }
}
