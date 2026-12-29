import { Column, Entity, Index, PrimaryGeneratedColumn, Unique } from 'typeorm';
import { At, Id, Maybe, Now, OneOf, To } from './columns.js';
import { BED_STATUSES, LOCATION_KINDS, STAFF_KINDS, type BedStatus, type LocationKind, type StaffKind } from './enums.js';

@Entity('locations')
export class Location {
  @PrimaryGeneratedColumn('uuid') id: string;
  @Column('text', { unique: true }) name: string;
  /** For tight spaces. */
  @Column('text') short: string;
  @OneOf(LOCATION_KINDS, 'location_kind') kind: LocationKind;
}

@Entity('departments')
export class Department {
  @PrimaryGeneratedColumn('uuid') id: string;
  @Column('text', { unique: true }) name: string;
}

/** A ward with beds. */
@Entity('units')
export class Unit {
  @PrimaryGeneratedColumn('uuid') id: string;
  @Column('text') name: string;
  /** In front of the bed number: 4W-12. */
  @Column('text', { unique: true }) code: string;
  @Id() locationId: string;
  @To(() => Location, 'location_id') location: Location;
  @Id() departmentId: string;
  @To(() => Department, 'department_id') department: Department;
  /** How many patients one nurse looks after. */
  @Column('int', { default: 8 }) nurseRatio: number;
}

@Entity('beds')
@Unique(['unitId', 'label'])
export class Bed {
  @PrimaryGeneratedColumn('uuid') id: string;
  @Id() unitId: string;
  @To(() => Unit, 'unit_id') unit: Unit;
  @Column('text') label: string;
  @OneOf(BED_STATUSES, 'bed_status', { default: 'AVAILABLE' }) status: BedStatus;
  /** When a bed that is being cleaned should be ready. */
  @Maybe() readyAt: Date | null;
  @Column('boolean', { default: false }) cleanFirst: boolean;
  @Now() changedAt: Date;
  /** The demo clock may change this row. False as soon as a person has. */
  @Column('boolean', { default: false }) auto: boolean;
}

@Entity('staff')
export class Staff {
  @PrimaryGeneratedColumn('uuid') id: string;
  @Column('text') name: string;
  @Index() @OneOf(STAFF_KINDS, 'staff_kind') kind: StaffKind;
  @Column('text') title: string;
  @Id() departmentId: string;
  @To(() => Department, 'department_id') department: Department;
  @Id() locationId: string;
  @To(() => Location, 'location_id') location: Location;
  /** The ward a nurse belongs to. */
  @Id({ nullable: true }) unitId: string | null;
  @To(() => Unit, 'unit_id', { nullable: true }) unit: Unit | null;
  /** Clinic days and hours of a doctor. 0 is Sunday. */
  @Column('int', { array: true, default: '{}' }) workDays: number[];
  @Column('int', { default: 480 }) startMinute: number;
  @Column('int', { default: 1080 }) endMinute: number;
  /** Most hours in a week, for nurses. */
  @Column('int', { default: 48 }) maxHours: number;
  @Column('int', { default: 0 }) hourlyCents: number;
  @Column('boolean', { default: true }) active: boolean;
}

/** A nurse's shift on a ward. */
@Entity('shifts')
@Unique(['staffId', 'startsAt'])
export class Shift {
  @PrimaryGeneratedColumn('uuid') id: string;
  @Id() staffId: string;
  @To(() => Staff, 'staff_id') staff: Staff;
  @Id() unitId: string;
  @To(() => Unit, 'unit_id') unit: Unit;
  @Index() @At() startsAt: Date;
  @At() endsAt: Date;
}
