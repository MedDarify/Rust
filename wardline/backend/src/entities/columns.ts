import { Column, type ColumnOptions, JoinColumn, ManyToOne, type ObjectType } from 'typeorm';

/** A moment in time. */
export const At = (options: ColumnOptions = {}) => Column({ type: 'timestamptz', ...options });
/** A moment that may not have come yet. */
export const Maybe = () => Column({ type: 'timestamptz', nullable: true });
export const Now = () => Column({ type: 'timestamptz', default: () => 'now()' });
/** One value from a fixed list. */
export const OneOf = (values: readonly string[], enumName: string, options: ColumnOptions = {}) => Column({ type: 'enum', enum: values as string[], enumName, ...options });

/** Points to another table. The id column is its own property, so most queries need no join. */
export const To =
  <T>(target: () => ObjectType<T>, column: string, options: { nullable?: boolean; onDelete?: 'CASCADE' } = {}): PropertyDecorator =>
  (object, key) => {
    ManyToOne(target, { nullable: options.nullable ?? false, onDelete: options.onDelete })(object, key as string);
    JoinColumn({ name: column })(object, key as string);
  };
export const Id = (options: ColumnOptions = {}) => Column({ type: 'uuid', ...options });
