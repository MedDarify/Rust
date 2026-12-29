import type { LabStatus } from '../entities/enums.js';

/** Sample ranges for the demo. They are not medical advice. */
export const LAB_TESTS = [
  { name: 'Hemoglobin', unit: 'g/dL', low: 12, high: 17, sample: 'Blood', hours: 2 },
  { name: 'White blood cells', unit: '10³/µL', low: 4, high: 11, sample: 'Blood', hours: 2 },
  { name: 'Glucose, fasting', unit: 'mg/dL', low: 70, high: 100, sample: 'Blood', hours: 2 },
  { name: 'Potassium', unit: 'mmol/L', low: 3.5, high: 5.1, sample: 'Blood', hours: 2 },
  { name: 'Creatinine', unit: 'mg/dL', low: 0.6, high: 1.3, sample: 'Blood', hours: 3 },
  { name: 'LDL cholesterol', unit: 'mg/dL', low: 0, high: 130, sample: 'Blood', hours: 4 },
  { name: 'TSH', unit: 'mIU/L', low: 0.4, high: 4.5, sample: 'Blood', hours: 6 },
  { name: 'Urine protein', unit: 'mg/dL', low: 0, high: 14, sample: 'Urine', hours: 3 },
] as const;
export const LAB_NAMES = LAB_TESTS.map((t) => t.name);
export const labTest = (name: string) => LAB_TESTS.find((t) => t.name === name) ?? LAB_TESTS[0];

export type Flag = 'low' | 'normal' | 'high';
export function flagOf(test: { low: number; high: number }, value: number): Flag {
  return value < test.low ? 'low' : value > test.high ? 'high' : 'normal';
}

/** The next step of an order. A result needs a value and a signature needs a person, so both have their own calls. */
export const NEXT_LAB: Partial<Record<LabStatus, LabStatus>> = { ORDERED: 'COLLECTED', COLLECTED: 'IN_LAB' };
