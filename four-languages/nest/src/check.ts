import { BadRequestException, type PipeTransform } from "@nestjs/common";
import type { ZodType } from "zod";

export class Check<T> implements PipeTransform<unknown, T> {
  constructor(private readonly shape: ZodType<T>) {}

  transform(value: unknown): T {
    const result = this.shape.safeParse(value);
    if (!result.success) throw new BadRequestException("Check the day, the slot and the name.");
    return result.data;
  }
}
