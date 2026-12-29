import type { Role } from '../entities/enums.js';

/** The sign-ins of the sample hospital. All of them use DEMO_PASSWORD. */
export const PEOPLE: [name: string, email: string, role: Role][] = [
  ['Nora Whitfield', 'demo@wardline.test', 'ADMIN'],
  ['Tomas Reyes', 'ops@wardline.test', 'OPS'],
  ['Dr Ada Lindgren', 'doctor@wardline.test', 'PHYSICIAN'],
  ['June Park', 'nurse@wardline.test', 'NURSE'],
  ['Sam Ortega', 'desk@wardline.test', 'FRONT_DESK'],
  ['Priya Nair', 'billing@wardline.test', 'BILLING'],
  ['Marcus Bell', 'executive@wardline.test', 'EXECUTIVE'],
];
