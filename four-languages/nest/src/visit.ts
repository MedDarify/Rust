import { Column, Entity, PrimaryGeneratedColumn } from "typeorm";
import { z } from "zod";

@Entity("visits")
export class Visit {
  @PrimaryGeneratedColumn({ type: "bigint" }) id: string;
  @Column({ type: "date" }) day: string;
  @Column({ type: "smallint" }) slot: number;
  @Column({ type: "text" }) name: string;
}

export const Day = z.iso.date();
export const Booking = z.object({
  day: Day,
  slot: z.int().min(0).max(15),
  name: z.string().trim().min(1).max(80),
});
export type Booking = z.infer<typeof Booking>;
