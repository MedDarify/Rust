import type { Repository } from 'typeorm';
import type { Run } from '../entities/index.js';
import type { RunItem, RunStep } from '../views.js';

export type StepResult = { tags?: string[]; items?: RunItem[]; tool?: string } | undefined;

/** Keeps the steps of a run in the database while it works, so that a person can watch. */
export class Working {
  private at = 0;
  constructor(
    private readonly runs: Repository<Run>,
    readonly run: Run,
    names: string[],
    tools: string[],
  ) {
    run.steps = names.map((name, i): RunStep => ({ name, tool: tools[Math.min(i, tools.length - 1)], state: 'LATER', ms: 0 }));
  }
  /** Does the next step and remembers how long it took. */
  async step<T>(work: () => Promise<{ value: T } & NonNullable<StepResult>>): Promise<T> {
    const { state } = await this.runs.findOneOrFail({ where: { id: this.run.id }, select: { id: true, state: true } });
    if (state === 'STOPPED') throw new Stopped();
    const step = this.run.steps[this.at++];
    step.state = 'RUNNING';
    await this.runs.update({ id: this.run.id }, { steps: this.run.steps });
    const began = performance.now();
    try {
      const { value, ...result } = await work();
      Object.assign(step, result, { state: 'DONE' });
      return value;
    } catch (error) {
      step.state = 'FAILED';
      throw error;
    } finally {
      step.ms = Math.max(1, Math.round(performance.now() - began));
      this.run.ms += step.ms;
      await this.runs.update({ id: this.run.id }, { steps: this.run.steps, ms: this.run.ms });
    }
  }
}
/** A person stopped the run. */
export class Stopped extends Error {}
/** The run cannot go on, and the message says why. */
export class CannotGoOn extends Error {}
