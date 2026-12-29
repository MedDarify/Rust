import type { Role } from '../core/access.js';

/** A made-up machine shop. Its names, people and figures belong to nobody. */
export const COMPANY = { name: 'Tamarack Machine Works', city: 'Duluth, Minnesota' };

/** The sign-ins of the sample company. All of them use DEMO_PASSWORD. */
export const PEOPLE: [name: string, email: string, role: Role, title: string][] = [
  ['Ingrid Solberg', 'admin@kerf.test', 'ADMIN', 'Plant manager'],
  ['Mateo Rivas', 'planner@kerf.test', 'PLANNER', 'Production planner'],
  ['Dana Whitlock', 'operator@kerf.test', 'OPERATOR', 'Lead machinist'],
  ['Priya Raman', 'buyer@kerf.test', 'BUYER', 'Purchasing'],
  ['Tobias Lund', 'quality@kerf.test', 'QUALITY', 'Quality engineer'],
  ['Renee Castel', 'sales@kerf.test', 'SALES', 'Account manager'],
  ['Osman Demir', 'finance@kerf.test', 'FINANCE', 'Controller'],
];
export const OPERATORS = ['Dana Whitlock', 'Eli Nakamura', 'Sofia Brandt', 'Jonah Pike', 'Amara Osei', 'Viktor Hale', 'Lena Fischer', 'Caleb Stone'];

export type Kind = 'MILL' | 'LATHE' | 'LASER' | 'BRAKE' | 'WELD' | 'PAINT' | 'ASSEMBLY' | 'INSPECT';
export const CENTERS: [code: string, name: string, kind: Kind, hourlyRate: number, x: number, y: number][] = [
  ['MC-1', '5-axis mill', 'MILL', 96_00, -9, -5],
  ['MC-2', 'Vertical mill A', 'MILL', 78_00, -4.5, -5],
  ['MC-3', 'Vertical mill B', 'MILL', 78_00, 0, -5],
  ['LT-1', 'Turning center', 'LATHE', 72_00, 4.5, -5],
  ['LT-2', 'Bar-feed lathe', 'LATHE', 66_00, 9, -5],
  ['LS-1', 'Fiber laser', 'LASER', 112_00, -9, 0.5],
  ['PB-1', 'Press brake', 'BRAKE', 58_00, -4.5, 0.5],
  ['WC-1', 'Robot weld cell', 'WELD', 64_00, 0.5, 0.5],
  ['PT-1', 'Powder coat line', 'PAINT', 49_00, 6.5, 0.5],
  ['AS-1', 'Assembly bench A', 'ASSEMBLY', 34_00, -6.5, 6],
  ['AS-2', 'Assembly bench B', 'ASSEMBLY', 34_00, -1, 6],
  ['QC-1', 'Measuring machine', 'INSPECT', 52_00, 5.5, 6],
];

export const SUPPLIERS: [name: string, contact: string, city: string, leadDays: number, onTime: number][] = [
  ['Iron Range Metals', 'Hollis Grant', 'Hibbing', 6, 0.94],
  ['Lakehead Alloys', 'Mina Duarte', 'Superior', 9, 0.88],
  ['Precision Bearing Co-op', 'Arvid Holm', 'Minneapolis', 7, 0.97],
  ['Boundary Fasteners', 'Joy Okafor', 'Saint Paul', 4, 0.96],
  ['Northern Coatings', 'Pavel Orlov', 'Fargo', 8, 0.83],
  ['Cutwell Tooling', 'Grace Lindqvist', 'Green Bay', 5, 0.91],
];

export type ItemKind = 'RAW' | 'PART' | 'CONSUMABLE' | 'FINISHED';
/** sku, name, kind, unit, cost, supplier, bin, days of use that one order covers */
export const MATERIALS: [sku: string, name: string, kind: ItemKind, unit: string, cost: number, supplier: number, bin: string, cover: number][] = [
  ['AL-6061-PL', 'Aluminium plate 6061, 20 mm', 'RAW', 'kg', 5_40, 1, 'R1-02', 24],
  ['AL-6082-BR', 'Aluminium bar 6082, Ø60', 'RAW', 'kg', 4_90, 1, 'R1-05', 26],
  ['ST-4140-BR', 'Steel bar 4140, Ø80', 'RAW', 'kg', 2_85, 0, 'R2-01', 22],
  ['ST-1018-PL', 'Steel plate 1018, 12 mm', 'RAW', 'kg', 1_95, 0, 'R2-04', 22],
  ['SS-304-SH', 'Stainless sheet 304, 2 mm', 'RAW', 'kg', 4_35, 0, 'R3-01', 25],
  ['TU-RHS-50', 'Steel tube 50×50×3', 'RAW', 'm', 7_20, 0, 'R3-06', 28],
  ['BR-6204', 'Ball bearing 6204-2RS', 'PART', 'pcs', 3_80, 2, 'P1-03', 30],
  ['BR-LM20', 'Linear bearing LM20', 'PART', 'pcs', 6_90, 2, 'P1-08', 30],
  ['SL-NBR-32', 'Shaft seal NBR 32×47', 'PART', 'pcs', 1_65, 2, 'P1-11', 34],
  ['FS-M8-30', 'Socket screw M8×30, A2', 'PART', 'pcs', 22, 3, 'P2-01', 30],
  ['FS-M6-16', 'Socket screw M6×16, A2', 'PART', 'pcs', 14, 3, 'P2-02', 30],
  ['EL-GLAND', 'Cable gland M20', 'PART', 'pcs', 1_10, 3, 'P2-09', 36],
  ['HN-PIANO', 'Piano hinge 600 mm', 'PART', 'pcs', 8_40, 3, 'P2-12', 36],
  ['WR-ER70', 'Weld wire ER70S-6', 'CONSUMABLE', 'kg', 3_90, 5, 'C1-02', 40],
  ['PC-RAL7016', 'Powder RAL 7016', 'CONSUMABLE', 'kg', 9_20, 4, 'C1-05', 30],
  ['TL-INSERT', 'Carbide insert CNMG', 'CONSUMABLE', 'pcs', 7_60, 5, 'C2-01', 30],
];

export type Step = [name: string, kind: Kind, setup: number, run: number];
export type Product = { sku: string; name: string; bom: [sku: string, qty: number][]; steps: Step[]; margin: number; measures: [name: string, nominal: number, tolerance: number, unit: string][] };
export const PRODUCTS: Product[] = [
  {
    sku: 'KF-1010', name: 'Servo mount bracket', margin: 0.34,
    bom: [['AL-6061-PL', 1.4], ['FS-M6-16', 4], ['TL-INSERT', 0.02]],
    steps: [['Mill faces and pockets', 'MILL', 45, 13.1], ['Drill and tap', 'MILL', 25, 5.6], ['Final check and pack', 'INSPECT', 10, 2.9]],
    measures: [['Bore diameter', 47, 0.02, 'mm'], ['Overall length', 120, 0.1, 'mm'], ['Flatness', 0, 0.05, 'mm']],
  },
  {
    sku: 'KF-1020', name: 'Gearbox housing', margin: 0.38,
    bom: [['AL-6061-PL', 6.8], ['BR-6204', 2], ['SL-NBR-32', 2], ['FS-M8-30', 8], ['TL-INSERT', 0.06]],
    steps: [['Rough mill', 'MILL', 60, 24.5], ['Finish mill and bore', 'MILL', 50, 19.2], ['Fit bearings and seals', 'ASSEMBLY', 15, 11.5], ['Measure bores', 'INSPECT', 15, 8.3]],
    measures: [['Bore A', 47, 0.015, 'mm'], ['Bore B', 62, 0.018, 'mm'], ['Center distance', 88.5, 0.03, 'mm']],
  },
  {
    sku: 'KF-1030', name: 'Linear rail carriage', margin: 0.36,
    bom: [['AL-6082-BR', 2.1], ['BR-LM20', 4], ['FS-M6-16', 8]],
    steps: [['Turn blanks', 'LATHE', 35, 11.4], ['Mill rail seats', 'MILL', 40, 11.9], ['Press in bearings', 'ASSEMBLY', 12, 8.3], ['Final check and pack', 'INSPECT', 10, 4.5]],
    measures: [['Rail pitch', 60, 0.02, 'mm'], ['Seat height', 24.5, 0.03, 'mm']],
  },
  {
    sku: 'KF-2010', name: 'Control enclosure', margin: 0.31,
    bom: [['SS-304-SH', 9.6], ['HN-PIANO', 1], ['EL-GLAND', 6], ['FS-M6-16', 14], ['WR-ER70', 0.08]],
    steps: [['Laser cut panels', 'LASER', 20, 13], ['Bend', 'BRAKE', 30, 21.8], ['Weld seams', 'WELD', 25, 23], ['Fit door and glands', 'ASSEMBLY', 10, 19.5]],
    measures: [['Height', 600, 0.8, 'mm'], ['Width', 400, 0.8, 'mm'], ['Door gap', 2.5, 0.6, 'mm']],
  },
  {
    sku: 'KF-2020', name: 'Conveyor roller', margin: 0.33,
    bom: [['TU-RHS-50', 0.9], ['ST-4140-BR', 2.4], ['BR-6204', 2], ['SL-NBR-32', 2]],
    steps: [['Turn shaft', 'LATHE', 30, 10.1], ['Weld end caps', 'WELD', 20, 12.2], ['Powder coat', 'PAINT', 30, 8.8], ['Fit bearings', 'ASSEMBLY', 10, 6.2]],
    measures: [['Shaft diameter', 20, 0.013, 'mm'], ['Runout', 0, 0.2, 'mm']],
  },
  {
    sku: 'KF-2030', name: 'Hydraulic manifold', margin: 0.41,
    bom: [['ST-4140-BR', 8.2], ['SL-NBR-32', 4], ['TL-INSERT', 0.09]],
    steps: [['Saw and face', 'LATHE', 25, 13.5], ['Drill galleries', 'MILL', 70, 28], ['Deburr and flush', 'ASSEMBLY', 10, 12.6], ['Pressure test', 'INSPECT', 20, 12.2]],
    measures: [['Port thread depth', 18, 0.2, 'mm'], ['Gallery diameter', 12, 0.05, 'mm'], ['Test pressure', 250, 5, 'bar']],
  },
  {
    sku: 'KF-3010', name: 'Robot base plate', margin: 0.35,
    bom: [['ST-1018-PL', 34], ['FS-M8-30', 12], ['PC-RAL7016', 0.5]],
    steps: [['Laser cut blank', 'LASER', 15, 20.2], ['Mill datum faces', 'MILL', 45, 21.9], ['Powder coat', 'PAINT', 30, 22], ['Final check and pack', 'INSPECT', 10, 5.8]],
    measures: [['Flatness', 0, 0.08, 'mm'], ['Bolt circle', 340, 0.1, 'mm'], ['Coat thickness', 80, 15, 'µm']],
  },
  {
    sku: 'KF-3020', name: 'Spindle adapter', margin: 0.43,
    bom: [['ST-4140-BR', 3.6], ['FS-M8-30', 6], ['TL-INSERT', 0.05]],
    steps: [['Turn', 'LATHE', 40, 21.3], ['Mill drive slots', 'MILL', 35, 9.5], ['Measure taper', 'INSPECT', 15, 9.3]],
    measures: [['Taper angle', 16.594, 0.01, '°'], ['Runout', 0, 0.005, 'mm']],
  },
];

export const CUSTOMERS: [name: string, contact: string, city: string, terms: number, weight: number][] = [
  ['Aurelia Robotics', 'Noor Haddad', 'Ann Arbor', 30, 5],
  ['Kestrel Conveyors', 'Wade Marlin', 'Milwaukee', 30, 4],
  ['Glacier Food Systems', 'Tilda Moe', 'Fargo', 45, 3],
  ['Pinecrest Hydraulics', 'Rafael Soto', 'Des Moines', 30, 3],
  ['Orbit Packaging', 'Hanae Mori', 'Chicago', 60, 3],
  ['Stonebridge Automation', 'Colm Doyle', 'Rochester', 30, 2],
  ['Redwater Pumps', 'Lucia Ferrer', 'Sioux Falls', 45, 2],
  ['Halyard Marine', 'Nils Aker', 'Duluth', 30, 1],
];
export const WARES = PRODUCTS.map((p) => p.sku);
