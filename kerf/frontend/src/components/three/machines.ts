import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";

/**
 * The machines of the shop, built from simple shapes. Plain three.js, so the same models stand in
 * the 3D hall of the app and in front of the camera of scripts/pictures.mjs.
 * One unit is one meter. Every machine stands on y = 0 and looks at +z.
 */
export type Model = {
  group: THREE.Group;
  /** Moves the parts. `t` is in seconds. */
  tick: (t: number) => void;
  /** Lights up while it works: the arc of the welder, the spot of the laser. */
  glow: THREE.Object3D[];
  /** The signal light on top. */
  lamp: THREE.MeshStandardMaterial;
};
export type ModelKind = "MILL" | "LATHE" | "LASER" | "BRAKE" | "WELD" | "PAINT" | "ASSEMBLY" | "INSPECT" | "RACK" | "PART";

const std = (color: string, roughness: number, metalness = 0, more: THREE.MeshStandardMaterialParameters = {}) => new THREE.MeshStandardMaterial({ color, roughness, metalness, ...more });
const M = {
  shell: std("#ecece4", 0.5, 0.05),
  shade: std("#d3d3c8", 0.6, 0.05),
  dark: std("#2b2b26", 0.55, 0.2),
  black: std("#161613", 0.5, 0.2),
  steel: std("#c3c6c2", 0.28, 0.85),
  iron: std("#8b8e89", 0.45, 0.75),
  alu: std("#dfe2de", 0.35, 0.6),
  lime: std("#c4ee2e", 0.45, 0.05),
  brass: std("#d9b04a", 0.3, 0.8),
  wood: std("#cfae7f", 0.75),
  granite: std("#3a3b3c", 0.35, 0.1),
  glass: std("#3b4038", 0.08, 0.2, { transparent: true, opacity: 0.32, depthWrite: false }),
  screen: std("#0f1a08", 0.3, 0, { emissive: "#a8d60f", emissiveIntensity: 0.55 }),
  spark: new THREE.MeshBasicMaterial({ color: "#f4ffd0", toneMapped: false }),
  blue: std("#5d8fa8", 0.6),
  orange: std("#d98a3a", 0.6),
};

type At = [x: number, y: number, z: number];
class Kit {
  readonly group = new THREE.Group();
  readonly glow: THREE.Object3D[] = [];
  readonly lamp = std("#a9a99c", 0.4, 0, { emissive: "#a9a99c", emissiveIntensity: 0.9 });
  private readonly target: THREE.Object3D;
  constructor(target?: THREE.Object3D) {
    this.target = target ?? this.group;
  }
  add<T extends THREE.Object3D>(o: T, [x, y, z]: At, parent = this.target) {
    o.position.set(x, y, z);
    parent.add(o);
    return o;
  }
  /** A box with soft edges. `at` is its middle, y from its foot. */
  box(size: At, at: At, material: THREE.Material, parent?: THREE.Object3D, radius = 0.03) {
    const [w, h, d] = size;
    const mesh = new THREE.Mesh(new RoundedBoxGeometry(w, h, d, 2, Math.min(radius, w / 2.1, h / 2.1, d / 2.1)), material);
    mesh.castShadow = mesh.receiveShadow = true;
    return this.add(mesh, [at[0], at[1] + h / 2, at[2]], parent);
  }
  /** A round bar. `axis` is the way it points. */
  bar(radius: number, length: number, at: At, material: THREE.Material, axis: "x" | "y" | "z" = "y", parent?: THREE.Object3D, top = radius) {
    const mesh = new THREE.Mesh(new THREE.CylinderGeometry(top, radius, length, 28), material);
    if (axis === "x") mesh.rotation.z = Math.PI / 2;
    if (axis === "z") mesh.rotation.x = Math.PI / 2;
    mesh.castShadow = mesh.receiveShadow = true;
    return this.add(mesh, at, parent);
  }
  empty(at: At, parent?: THREE.Object3D) {
    return this.add(new THREE.Group(), at, parent);
  }
  /** The three-part light on top of a machine. */
  signal(x: number, y: number, z: number) {
    this.bar(0.02, 0.18, [x, y + 0.09, z], M.dark);
    this.bar(0.055, 0.2, [x, y + 0.27, z], this.lamp);
    this.bar(0.058, 0.03, [x, y + 0.385, z], M.dark);
  }
  /** A screen on an arm, tilted to the person in front of it. */
  panel(x: number, y: number, z: number, turn = -0.35) {
    const g = this.empty([x, y, z]);
    g.rotation.y = turn;
    this.box([0.5, 0.66, 0.09], [0, 0, 0], M.dark, g);
    this.box([0.4, 0.3, 0.02], [0, 0.29, 0.045], M.screen, g, 0.01);
    for (let i = 0; i < 4; i++) this.box([0.07, 0.05, 0.02], [-0.15 + i * 0.1, 0.16, 0.05], M.shade, g, 0.008);
    this.bar(0.035, 0.025, [-0.13, 0.08, 0.055], M.orange, "z", g);
    this.box([0.18, 0.05, 0.03], [0.09, 0.055, 0.05], M.lime, g, 0.01);
  }
  spark(at: At, size: number, parent?: THREE.Object3D) {
    const dot = this.add(new THREE.Mesh(new THREE.SphereGeometry(size, 12, 8), M.spark), at, parent);
    const light = new THREE.PointLight("#e6ff8a", 2.4, 2.4, 1.6);
    dot.add(light);
    this.glow.push(dot);
    return dot;
  }
  done(tick: (t: number) => void): Model {
    return { group: this.group, glow: this.glow, lamp: this.lamp, tick };
  }
}

/** Back and forth between -1 and 1, slow at the ends. */
const swing = (t: number, seconds: number) => Math.sin((t / seconds) * Math.PI * 2);

function mill() {
  const k = new Kit();
  k.box([2.7, 0.3, 1.9], [0, 0, 0], M.dark);
  k.box([2.7, 1.85, 0.14], [0, 0.3, -0.86], M.shade);
  k.box([0.5, 1.85, 1.8], [-1.1, 0.3, 0], M.shell, undefined, 0.06);
  k.box([0.42, 1.85, 1.8], [1.14, 0.3, 0], M.shell, undefined, 0.06);
  k.box([2.7, 0.2, 1.8], [0, 2.1, 0], M.shell, undefined, 0.06);
  k.box([1.8, 0.5, 0.12], [0.02, 0.3, 0.82], M.shell);
  k.box([1.8, 0.06, 0.13], [0.02, 0.8, 0.825], M.lime, undefined, 0.01);
  for (const x of [-0.42, 0.47]) {
    k.box([0.86, 1.22, 0.03], [x, 0.87, 0.82], M.glass, undefined, 0.01);
    k.box([0.05, 1.22, 0.05], [x + (x < 0 ? 0.4 : -0.4), 0.87, 0.84], M.dark, undefined, 0.01);
  }
  k.bar(0.018, 0.5, [-0.08, 1.45, 0.89], M.steel);
  k.bar(0.018, 0.5, [0.13, 1.45, 0.89], M.steel);
  const table = k.empty([0, 0.72, 0]);
  k.box([1.4, 0.12, 0.7], [0, 0, 0], M.iron, table);
  for (const z of [-0.2, 0, 0.2]) k.box([1.4, 0.015, 0.04], [0, 0.115, z], M.black, table, 0.004);
  k.box([0.5, 0.14, 0.34], [0, 0.12, 0], M.steel, table);
  k.box([0.34, 0.16, 0.22], [0, 0.24, 0], M.alu, table, 0.015);
  k.box([0.62, 1.2, 0.35], [0, 0.85, -0.66], M.dark);
  const head = k.empty([0, 1.45, 0]);
  k.box([0.44, 0.6, 0.62], [0, 0, -0.18], M.shell, head, 0.05);
  const spindle = k.empty([0, 0, 0], head);
  k.bar(0.12, 0.16, [0, -0.07, 0], M.steel, "y", spindle);
  k.bar(0.05, 0.14, [0, -0.2, 0], M.iron, "y", spindle, 0.085);
  k.bar(0.022, 0.16, [0, -0.32, 0], M.brass, "y", spindle);
  k.box([0.012, 0.13, 0.05], [0, -0.39, 0], M.steel, spindle, 0.004);
  k.panel(1.5, 0.95, 0.98);
  k.bar(0.03, 0.4, [1.4, 1.75, 0.8], M.dark, "z");
  k.box([0.62, 0.5, 1.1], [-1.62, 0, -0.1], M.shade);
  k.box([0.5, 0.05, 0.9], [-1.62, 0.5, -0.1], M.dark);
  k.signal(1.1, 2.3, -0.5);
  return k.done((t) => {
    spindle.rotation.y = t * 26;
    table.position.x = swing(t, 7) * 0.2;
    table.position.z = swing(t + 1.3, 5) * 0.09;
    head.position.y = 1.45 + Math.max(0, swing(t, 11)) * 0.13;
  });
}

function lathe() {
  const k = new Kit();
  k.box([3.1, 0.55, 1.5], [0, 0, 0], M.dark);
  k.box([3.1, 1.25, 0.5], [0, 0.55, -0.48], M.shade, undefined, 0.05);
  k.box([0.95, 1.3, 1.45], [-1.07, 0.55, 0], M.shell, undefined, 0.06);
  k.box([0.55, 1.3, 1.45], [1.28, 0.55, 0], M.shell, undefined, 0.06);
  k.box([1.65, 0.16, 1.1], [0.22, 1.7, -0.17], M.shell, undefined, 0.04);
  k.box([1.65, 0.26, 0.1], [0.22, 0.55, 0.66], M.shell);
  k.box([1.65, 0.05, 0.11], [0.22, 0.81, 0.665], M.lime, undefined, 0.01);
  const door = k.box([1.58, 1.02, 0.03], [0.22, 0.86, 0.52], M.glass, undefined, 0.01);
  door.rotation.x = -0.3;
  const chuck = k.empty([-0.58, 1.18, -0.02]);
  k.bar(0.3, 0.2, [0.1, 0, 0], M.iron, "x", chuck);
  k.bar(0.26, 0.05, [0.22, 0, 0], M.steel, "x", chuck);
  for (let i = 0; i < 3; i++) {
    const jaw = k.empty([0.27, 0, 0], chuck);
    jaw.rotation.x = (i * Math.PI * 2) / 3;
    k.box([0.12, 0.13, 0.09], [0.02, 0.06, 0], M.steel, jaw, 0.012);
  }
  k.bar(0.095, 0.75, [0.62, 0, 0], M.alu, "x", chuck);
  k.bar(0.07, 0.25, [1.08, 0, 0], M.brass, "x", chuck);
  k.box([0.012, 0.03, 0.02], [0.96, 0.08, 0], M.iron, chuck, 0.002);
  const turret = k.empty([0.55, 1.0, -0.24]);
  k.box([0.36, 0.34, 0.24], [0.16, 0, -0.05], M.dark, turret);
  const wheel = k.empty([0.02, 0.2, 0.06], turret);
  k.bar(0.2, 0.13, [0, 0, 0], M.steel, "x", wheel);
  for (let i = 0; i < 8; i++) {
    const tool = k.empty([0, 0, 0], wheel);
    tool.rotation.x = (i * Math.PI) / 4;
    k.box([0.06, 0.11, 0.05], [0, 0.17, 0], M.black, tool, 0.008);
  }
  k.panel(1.62, 0.92, 0.82);
  k.signal(1.3, 1.85, -0.3);
  return k.done((t) => {
    chuck.rotation.x = t * 17;
    turret.position.x = 0.5 + swing(t, 8) * 0.22;
    wheel.rotation.x = Math.floor(t / 8) * (Math.PI / 4);
  });
}

function laser() {
  const k = new Kit();
  k.box([3.5, 0.62, 2], [0, 0, 0], M.shell, undefined, 0.06);
  k.box([3.52, 0.07, 2.02], [0, 0.42, 0], M.lime, undefined, 0.01);
  k.box([3.2, 0.06, 1.7], [0, 0.6, 0], M.black, undefined, 0.01);
  for (let i = 0; i < 15; i++) k.box([0.02, 0.05, 1.66], [-1.47 + i * 0.21, 0.64, 0], M.iron, undefined, 0.002);
  k.box([2.7, 0.018, 1.4], [0, 0.69, 0], M.steel, undefined, 0.004);
  for (const [x, z, r] of [[-0.95, -0.35, 0.2], [-0.95, 0.32, 0.2], [-0.4, -0.35, 0.2], [-0.4, 0.32, 0.2]]) {
    const cut = new THREE.Mesh(new THREE.TorusGeometry(r, 0.008, 6, 40), M.black);
    cut.rotation.x = Math.PI / 2;
    k.add(cut, [x, 0.71, z]);
  }
  for (const z of [-0.94, 0.94]) k.box([3.3, 0.14, 0.12], [0, 0.62, z], M.dark);
  const gantry = k.empty([0, 0, 0]);
  k.box([0.34, 0.3, 2.06], [0, 0.95, 0], M.shell, gantry, 0.05);
  for (const z of [-0.94, 0.94]) k.box([0.3, 0.32, 0.14], [0, 0.72, z], M.dark, gantry);
  const head = k.empty([0.22, 0.9, 0], gantry);
  k.box([0.2, 0.42, 0.24], [0, 0, 0], M.dark, head);
  k.bar(0.02, 0.17, [0, -0.08, 0], M.brass, "y", head, 0.05);
  k.spark([0, -0.18, 0], 0.028, head);
  k.box([0.9, 1.5, 0.6], [1.3, 0, -1.4], M.shell, undefined, 0.05);
  k.box([0.62, 0.5, 0.02], [1.3, 0.75, -1.095], M.dark);
  k.panel(2.02, 0.72, 0.75, -0.5);
  k.signal(1.55, 1.5, -1.4);
  return k.done((t) => {
    const a = t * 1.5;
    gantry.position.x = 0.35 + Math.floor((t / 12) % 2) * 0.55 + Math.cos(a) * 0.2 - 0.22;
    head.position.z = -0.35 + Math.floor((t / 6) % 2) * 0.67 + Math.sin(a) * 0.2;
  });
}

function brake() {
  const k = new Kit();
  k.box([2.9, 0.22, 1.3], [0, 0, -0.1], M.dark);
  for (const x of [-1.25, 1.25]) {
    k.box([0.26, 2.05, 0.75], [x, 0.2, -0.45], M.shell, undefined, 0.05);
    k.box([0.26, 0.75, 0.6], [x, 0.2, 0.15], M.shell, undefined, 0.05);
    k.box([0.26, 0.6, 0.6], [x, 1.65, 0.15], M.shell, undefined, 0.05);
    k.bar(0.07, 0.4, [x, 1.95, 0.52], M.steel);
  }
  k.box([2.3, 0.72, 0.22], [0, 0.2, 0.2], M.shade);
  k.box([2.3, 0.07, 0.14], [0, 0.92, 0.2], M.iron, undefined, 0.01);
  k.box([2.3, 0.05, 0.23], [0, 0.6, 0.2], M.lime, undefined, 0.01);
  const beam = k.empty([0, 1.35, 0.2]);
  k.box([2.24, 0.75, 0.2], [0, 0.12, 0], M.shell, beam, 0.04);
  k.box([2.2, 0.16, 0.06], [0, -0.03, 0], M.iron, beam, 0.01);
  const fold = k.empty([0, 1, 0.2]);
  const wings = [1, -1].map((side) => {
    const wing = k.empty([0, 0, 0], fold);
    k.box([1.5, 0.012, 0.42], [0, 0, side * 0.21], M.alu, wing, 0.003);
    return { wing, side };
  });
  k.box([0.5, 0.05, 0.28], [-0.7, 0.8, 0.5], M.dark);
  k.box([0.5, 0.05, 0.28], [0.7, 0.8, 0.5], M.dark);
  k.panel(1.75, 0.95, 0.55, -0.4);
  k.signal(-1.25, 2.25, -0.45);
  return k.done((t) => {
    const press = Math.max(0, swing(t, 5)) ** 0.6;
    beam.position.y = 1.35 - press * 0.3;
    for (const { wing, side } of wings) wing.rotation.x = -side * Math.max(0, press - 0.55) * 1.1;
  });
}

function weld() {
  const k = new Kit();
  k.box([3, 0.08, 2.2], [0, 0, 0], M.dark, undefined, 0.02);
  k.box([3, 1.7, 0.05], [0, 0.08, -1.05], M.glass, undefined, 0.01);
  for (const x of [-1.47, 0, 1.47]) k.box([0.06, 1.75, 0.07], [x, 0.08, -1.05], M.lime, undefined, 0.01);
  k.box([0.05, 1.7, 1.2], [-1.47, 0.08, -0.45], M.glass, undefined, 0.01);
  k.box([0.06, 1.75, 0.07], [-1.47, 0.08, 0.15], M.lime, undefined, 0.01);
  k.box([1.25, 0.09, 0.95], [0.72, 0.72, 0.1], M.iron);
  for (const [x, z] of [[0.2, -0.27], [1.24, -0.27], [0.2, 0.47], [1.24, 0.47]]) k.box([0.08, 0.66, 0.08], [x, 0.08, z], M.dark);
  k.box([0.7, 0.05, 0.46], [0.72, 0.81, 0.1], M.steel, undefined, 0.01);
  k.box([0.7, 0.3, 0.04], [0.72, 0.86, 0.02], M.steel, undefined, 0.01);
  k.box([0.04, 0.3, 0.42], [0.42, 0.86, 0.1], M.steel, undefined, 0.01);
  k.bar(0.3, 0.3, [-0.65, 0.23, -0.2], M.dark);
  const turn = k.empty([-0.65, 0.38, -0.2]);
  k.bar(0.26, 0.26, [0, 0.13, 0], M.lime, "y", turn);
  k.box([0.3, 0.36, 0.34], [0, 0.2, 0], M.lime, turn, 0.08);
  const upper = k.empty([0, 0.46, 0], turn);
  k.bar(0.15, 0.42, [0, 0, 0], M.dark, "z", upper);
  k.box([0.2, 0.85, 0.2], [0, 0, 0], M.lime, upper, 0.08);
  const fore = k.empty([0, 0.85, 0], upper);
  k.bar(0.13, 0.36, [0, 0, 0], M.dark, "z", fore);
  k.box([0.18, 0.85, 0.17], [0, 0, 0], M.lime, fore, 0.07);
  const wrist = k.empty([0, 0.88, 0], fore);
  k.bar(0.08, 0.2, [0, 0, 0], M.dark, "z", wrist);
  k.bar(0.035, 0.3, [0, 0.15, 0], M.steel, "y", wrist, 0.05);
  k.bar(0.03, 0.12, [0, 0.35, 0], M.brass, "y", wrist, 0.015);
  k.spark([0, 0.43, 0], 0.035, wrist);
  k.box([0.6, 0.95, 0.45], [-1.1, 0.08, 0.75], M.shell, undefined, 0.05);
  k.box([0.4, 0.22, 0.02], [-1.1, 0.68, 0.98], M.screen, undefined, 0.01);
  k.signal(1.47, 1.8, -1.05);
  return k.done((t) => {
    turn.rotation.y = -0.18 + swing(t, 6) * 0.16;
    upper.rotation.z = -0.52 + swing(t, 9) * 0.05;
    fore.rotation.z = -1.42 - swing(t, 9) * 0.05;
    wrist.rotation.z = -0.95;
  });
}

function paint() {
  const k = new Kit();
  k.box([3.8, 0.15, 1.6], [0, 0, 0], M.dark);
  k.box([2.6, 2, 0.12], [0, 0.15, -0.72], M.shell);
  k.box([2.6, 0.16, 1.55], [0, 2.1, 0], M.shell, undefined, 0.05);
  k.box([2.6, 0.55, 0.12], [0, 0.15, 0.72], M.shell);
  k.box([2.6, 0.06, 0.13], [0, 0.7, 0.725], M.lime, undefined, 0.01);
  for (const x of [-1.24, 0, 1.24]) k.box([0.12, 1.5, 0.12], [x, 0.65, 0.72], M.shell);
  for (const x of [-0.62, 0.62]) k.box([1.14, 1.35, 0.02], [x, 0.74, 0.72], M.glass, undefined, 0.005);
  k.bar(0.24, 0.65, [-0.6, 2.55, -0.2], M.shade);
  k.bar(0.24, 0.65, [0.6, 2.55, -0.2], M.shade);
  k.box([4.2, 0.08, 0.1], [0, 1.95, 0], M.dark);
  for (const x of [-1.95, 1.95]) k.box([0.08, 1.95, 0.08], [x, 0, 0], M.dark);
  const looks = [M.blue, M.blue, M.blue, M.orange, M.blue, M.blue];
  const parts = looks.map((look, i) => {
    const g = k.empty([i * 0.65 - 1.9, 1.95, 0]);
    k.bar(0.01, 0.45, [0, -0.22, 0], M.steel, "y", g);
    k.box([0.34, 0.5, 0.05], [0, -0.95, 0], look, g, 0.02);
    return g;
  });
  k.bar(0.03, 1.4, [-0.9, 1.05, -0.5], M.steel);
  k.bar(0.03, 1.4, [0.2, 1.05, -0.5], M.steel);
  k.panel(1.72, 0.85, 0.72, -0.3);
  k.signal(1.1, 2.26, 0.4);
  return k.done((t) => {
    parts.forEach((g, i) => {
      g.position.x = ((((i * 0.65 + t * 0.09) % 3.9) + 3.9) % 3.9) - 1.95;
      g.rotation.y = swing(t + i, 6) * 0.12;
    });
  });
}

function assembly() {
  const k = new Kit();
  k.box([2.6, 0.08, 1], [0, 0.86, 0], M.wood, undefined, 0.02);
  for (const x of [-1.2, 1.2]) for (const z of [-0.4, 0.4]) k.box([0.08, 0.86, 0.08], [x, 0, z], M.dark);
  k.box([0.62, 0.62, 0.8], [0.8, 0.2, 0], M.shell);
  for (const y of [0.26, 0.45, 0.64]) k.box([0.5, 0.015, 0.02], [0.8, y + 0.07, 0.405], M.dark, undefined, 0.004);
  k.box([2.6, 0.95, 0.05], [0, 1, -0.46], M.shade);
  k.box([2.6, 0.06, 0.24], [0, 1.95, -0.34], M.shell);
  k.box([2.2, 0.03, 0.08], [0, 1.92, -0.3], M.screen, undefined, 0.008);
  [M.lime, M.blue, M.lime, M.orange, M.blue, M.lime].forEach((look, i) => k.box([0.24, 0.15, 0.2], [-1.08 + i * 0.28, 1.34, -0.34], look));
  for (let i = 0; i < 5; i++) k.bar(0.018, 0.26 + (i % 3) * 0.05, [0.75 + i * 0.1, 1.6, -0.41], i % 2 ? M.steel : M.dark);
  const work = k.empty([-0.25, 0.94, 0.08]);
  k.bar(0.24, 0.03, [0, 0.015, 0], M.dark, "y", work);
  k.box([0.42, 0.26, 0.3], [0, 0.03, 0], M.alu, work, 0.03);
  for (const x of [-0.1, 0.1]) k.bar(0.07, 0.32, [x, 0.17, 0], M.steel, "z", work);
  const arm = k.empty([-0.25, 1.75, -0.05]);
  k.bar(0.012, 0.5, [0, 0.05, 0], M.black, "y", arm);
  const driver = k.empty([0, -0.28, 0.1], arm);
  k.bar(0.045, 0.26, [0, 0, 0], M.lime, "y", driver);
  k.bar(0.015, 0.14, [0, -0.19, 0], M.steel, "y", driver);
  k.bar(0.2, 0.05, [-0.4, 0.55, 0.95], M.dark);
  k.bar(0.03, 0.5, [-0.4, 0.28, 0.95], M.steel);
  k.bar(0.22, 0.03, [-0.4, 0.02, 0.95], M.dark);
  k.signal(1.2, 1.99, -0.38);
  return k.done((t) => {
    driver.position.y = -0.28 - Math.max(0, swing(t, 3)) * 0.12;
    driver.position.x = swing(t, 9) * 0.13;
    work.rotation.y = Math.floor(t / 6) * (Math.PI / 2) + THREE.MathUtils.smoothstep(t % 6, 5, 6) * (Math.PI / 2);
  });
}

function inspect() {
  const k = new Kit();
  for (const x of [-0.85, 0.85]) k.box([0.3, 0.6, 1.2], [x, 0, 0], M.shell, undefined, 0.05);
  k.box([2.4, 0.28, 1.6], [0, 0.6, 0], M.granite, undefined, 0.03);
  k.box([0.14, 0.08, 1.5], [-1.08, 0.88, 0], M.iron, undefined, 0.01);
  const bridge = k.empty([0, 0.9, 0]);
  k.box([0.24, 1.05, 0.34], [-1.06, 0, 0], M.shell, bridge, 0.05);
  k.box([0.18, 1.05, 0.26], [1.06, 0, 0], M.shell, bridge, 0.05);
  k.box([2.5, 0.28, 0.34], [0, 1.02, 0], M.shell, bridge, 0.05);
  k.box([2.5, 0.05, 0.35], [0, 1.1, 0], M.lime, bridge, 0.01);
  const slide = k.empty([0, 1.0, 0.1], bridge);
  k.box([0.32, 0.42, 0.3], [0, 0, 0.1], M.dark, slide);
  const quill = k.empty([0, 0, 0.1], slide);
  k.box([0.1, 1, 0.1], [0, -0.3, 0], M.steel, quill, 0.01);
  k.bar(0.035, 0.09, [0, -0.34, 0], M.dark, "y", quill);
  k.bar(0.007, 0.14, [0, -0.45, 0], M.steel, "y", quill);
  const tip = new THREE.Mesh(new THREE.SphereGeometry(0.02, 16, 12), std("#c42f3b", 0.15));
  k.add(tip, [0, -0.53, 0], quill);
  k.box([0.62, 0.08, 0.5], [0.1, 0.88, 0.12], M.iron, undefined, 0.01);
  k.box([0.42, 0.2, 0.32], [0.1, 0.96, 0.12], M.alu, undefined, 0.03);
  for (const x of [0, 0.2]) k.bar(0.055, 0.34, [x, 1.06, 0.12], M.black, "z");
  k.box([0.5, 0.75, 0.5], [1.75, 0, 0.45], M.shell);
  k.box([0.56, 0.36, 0.04], [1.75, 0.9, 0.4], M.dark);
  k.box([0.5, 0.3, 0.02], [1.75, 0.93, 0.42], M.screen, undefined, 0.01);
  k.box([0.08, 0.16, 0.08], [1.75, 0.75, 0.38], M.dark);
  k.signal(-1.06, 2.22, 0);
  return k.done((t) => {
    slide.position.x = 0.1 + swing(t, 7) * 0.24;
    bridge.position.z = swing(t + 2, 9) * 0.16;
    quill.position.y = -0.02 + Math.max(0, swing(t, 2.3)) * 0.1;
  });
}

function rack() {
  const k = new Kit();
  for (const x of [-1.45, 0, 1.45]) for (const z of [-0.42, 0.42]) k.box([0.08, 2.5, 0.08], [x, 0, z], M.dark);
  for (const y of [0.25, 1, 1.75]) {
    for (const z of [-0.42, 0.42]) k.box([2.95, 0.09, 0.05], [0, y, z], M.lime, undefined, 0.01);
    k.box([2.85, 0.03, 0.8], [0, y + 0.08, 0], M.shade, undefined, 0.005);
  }
  for (let i = 0; i < 12; i++) k.bar(0.055, 1.05, [-1.22 + (i % 6) * 0.17, 0.43 + Math.floor(i / 6) * 0.115, 0], M.steel, "z");
  for (let i = 0; i < 9; i++) k.bar(0.07, 1, [0.25 + (i % 5) * 0.21, 0.44 + Math.floor(i / 5) * 0.14, 0], M.brass, "z");
  [M.wood, M.shell, M.blue].forEach((look, i) => k.box([0.38, 0.36, 0.6], [-1.2 + i * 0.46, 1.11, 0], look));
  for (let i = 0; i < 5; i++) k.box([1.1, 0.05, 0.75], [0.74, 1.11 + i * 0.065, 0], M.alu, undefined, 0.004);
  [M.lime, M.orange, M.lime, M.blue].forEach((look, i) => k.box([0.3, 0.24, 0.5], [-1.23 + i * 0.34, 1.86, 0], look));
  for (let i = 0; i < 4; i++) k.box([0.12, 0.12, 0.95], [0.35 + i * 0.22, 1.86, 0], M.iron, undefined, 0.01);
  k.signal(1.45, 2.5, -0.42);
  return k.done(() => {});
}

/** A finished part on a small plinth, for a price or an estimate. */
function part() {
  const k = new Kit();
  k.bar(1.05, 0.14, [0, 0.07, 0], M.shell);
  k.bar(1.06, 0.03, [0, 0.15, 0], M.lime);
  const g = k.empty([0, 0.17, 0]);
  k.box([1.15, 0.62, 0.72], [0, 0.12, 0], M.alu, g, 0.06);
  k.box([1.45, 0.12, 0.95], [0, 0, 0], M.alu, g, 0.03);
  for (const [x, r] of [[-0.27, 0.23], [0.27, 0.17]]) {
    k.bar(r + 0.07, 0.86, [x, 0.45, 0], M.alu, "z", g);
    k.bar(r, 0.875, [x, 0.45, 0], M.steel, "z", g);
    k.bar(r * 0.62, 0.89, [x, 0.45, 0], M.black, "z", g);
  }
  for (const x of [-0.62, 0.62]) for (const z of [-0.37, 0.37]) k.bar(0.045, 0.06, [x, 0.14, z], M.dark, "y", g);
  k.box([0.32, 0.08, 0.3], [0, 0.74, 0], M.dark, g);
  return k.done((t) => void (g.rotation.y = t * 0.25));
}

const BUILD: Record<ModelKind, () => Model> = { MILL: mill, LATHE: lathe, LASER: laser, BRAKE: brake, WELD: weld, PAINT: paint, ASSEMBLY: assembly, INSPECT: inspect, RACK: rack, PART: part };
export const build = (kind: string): Model => (BUILD[kind as ModelKind] ?? mill)();

/** Frees what `build` made. The materials are shared by all machines and stay. */
export function dispose(model: Model) {
  model.group.traverse((o) => {
    if (o instanceof THREE.Mesh) (o.geometry as THREE.BufferGeometry).dispose();
  });
  model.lamp.dispose();
}
