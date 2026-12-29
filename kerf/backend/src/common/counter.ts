import { Column, Entity, type EntityManager, PrimaryColumn } from 'typeorm';

/** The last number given out per kind of document. */
@Entity()
export class Counter {
  @PrimaryColumn({ type: 'text' }) name: string;
  @Column({ type: 'int' }) value: number;
}
/** The next one, such as WO-24188. The row stays locked until the document is saved, so there are no doubles. */
export async function nextNumber(tx: EntityManager, name: string, first = 1001) {
  const rows = (await tx.query('INSERT INTO counter (name, value) VALUES ($1, $2) ON CONFLICT (name) DO UPDATE SET value = counter.value + 1 RETURNING value', [name, first])) as { value: number }[];
  return `${name}-${rows[0].value}`;
}
