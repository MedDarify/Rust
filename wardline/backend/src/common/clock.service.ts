import { Injectable } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { addDays, dayOf, dayRange } from '../core/time.js';
import { Network } from '../entities/index.js';
import { Problem } from './problem.js';

/** The network and its time zone. */
@Injectable()
export class ClockService {
  private cached: Network | null = null;
  constructor(private readonly db: DataSource) {}

  async find() {
    this.cached ??= await this.db.getRepository(Network).findOneBy({ id: 1 });
    return this.cached;
  }
  async network() {
    const network = await this.find();
    if (!network) throw new Problem(409, 'This installation has no network yet. Open the setup page first.');
    return network;
  }
  /** Call after the network was made or changed. */
  forget() {
    this.cached = null;
  }
  /** Now, today and the edges of today. */
  async today() {
    const { timezone: tz } = await this.network();
    const now = new Date();
    const day = dayOf(now, tz);
    return { now, tz, day, ...dayRange(day, tz), tomorrow: addDays(day, 1) };
  }
}
