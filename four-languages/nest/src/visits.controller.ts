import { Body, ConflictException, Controller, Get, Post, Query } from "@nestjs/common";
import { InjectRepository } from "@nestjs/typeorm";
import { QueryFailedError, Repository } from "typeorm";
import { Check } from "./check.js";
import { Booking, Day, Visit } from "./visit.js";

const TAKEN = "23505";

@Controller()
export class VisitsController {
  constructor(@InjectRepository(Visit) private readonly visits: Repository<Visit>) {}

  @Get("health")
  health() {
    return { ok: true };
  }

  @Get("visits")
  list(@Query("day", new Check(Day)) day: string) {
    return this.visits.find({ where: { day }, order: { slot: "ASC" } });
  }

  @Post("visits")
  async book(@Body(new Check(Booking)) booking: Booking) {
    try {
      return await this.visits.save(this.visits.create(booking));
    } catch (e) {
      if (e instanceof QueryFailedError && e.driverError.code === TAKEN)
        throw new ConflictException("This time is taken.");
      throw e;
    }
  }
}
