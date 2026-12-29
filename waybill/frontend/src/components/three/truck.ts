import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import type { Pallet } from "@/lib/types";
import { Stage } from "./stage";

/*
 * A European truck, one unit is one meter. It drives towards +x: the front bumper is at 1.25,
 * the back doors are at BACK. The middle of the road is z = 0 and the road is y = 0.
 */
const FRONT = -1.95;
const LONG = 13.6;
const BACK = FRONT - LONG;
const WIDE = 2.5;
const FLOOR = 1.22;
const TOP = 4;
const AXLES = { steer: -0.18, drive: -3.85, trailer: [-11.1, -12.42, -13.74] };
const R = 0.5;

export type TruckLook = { color: string; cold: boolean; moving: boolean; pallets?: Pallet[]; picked?: number; dark: boolean };

const flat = (points: [number, number][]) => {
  const s = new THREE.Shape();
  points.forEach(([x, y], i) => (i ? s.lineTo(x, y) : s.moveTo(x, y)));
  s.closePath();
  return s;
};
/** A side view, pulled out to the full width with soft edges. */
function pull(shape: THREE.Shape, wide: number, bevel = 0.05) {
  const g = new THREE.ExtrudeGeometry(shape, { depth: wide - bevel * 2, bevelEnabled: bevel > 0, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 4, curveSegments: 20 });
  g.translate(0, 0, -(wide - bevel * 2) / 2);
  return g;
}

/** The name on the side of the trailer. */
function banner(dark: boolean) {
  const c = document.createElement("canvas");
  c.width = 1024;
  c.height = 256;
  const g = c.getContext("2d")!;
  g.fillStyle = dark ? "#2a2925" : "#1b1b19";
  g.beginPath();
  g.roundRect(20, 38, 180, 180, 52);
  g.fill();
  g.strokeStyle = "#fff";
  g.lineWidth = 14;
  g.lineCap = g.lineJoin = "round";
  g.beginPath();
  [[62, 102], [84, 158], [112, 98], [140, 158], [162, 102]].forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
  g.stroke();
  g.fillStyle = "#cdf353";
  g.beginPath();
  g.arc(162, 102, 17, 0, 7);
  g.fill();
  g.fillStyle = "#1b1b19";
  g.font = `500 172px ${getComputedStyle(document.body).fontFamily}`;
  g.textBaseline = "middle";
  g.fillText("Waybill", 238, 134);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

export class TruckStage extends Stage {
  private readonly truck = new THREE.Group();
  private readonly walls = new THREE.Group();
  private readonly cargo = new THREE.Group();
  private readonly wheels: THREE.Object3D[] = [];
  private readonly dashes: THREE.Mesh[] = [];
  private readonly fridge = new THREE.Group();
  private readonly paint: THREE.MeshPhysicalMaterial;
  private readonly lamps = new THREE.MeshStandardMaterial({ color: "#f7f6f0", emissive: "#fff3d6", emissiveIntensity: 0.4, roughness: 0.2 });
  private readonly shell: THREE.MeshPhysicalMaterial;
  private readonly made: { dispose: () => void }[] = [];
  private readonly corners: THREE.Vector3[] = [];
  private look: TruckLook;
  private yaw: number;
  private lift: number;
  private aim: { yaw: number; lift: number };
  private open = false;
  private held: { x: number; y: number; yaw: number; lift: number } | null = null;
  private touched = false;

  constructor(box: HTMLElement, look: TruckLook, view: "side" | "load" = "side") {
    super(box);
    this.look = look;
    this.aim = view === "load" ? { yaw: -118, lift: 34 } : { yaw: -52, lift: 7 };
    this.yaw = this.aim.yaw - (this.still ? 0 : 16);
    this.lift = this.aim.lift;
    this.camera.fov = view === "load" ? 22 : 30;
    this.renderer.toneMapping = THREE.NeutralToneMapping;
    this.renderer.toneMappingExposure = look.dark ? 0.8 : 1.12;
    this.scene.environmentIntensity = look.dark ? 0.42 : 0.62;
    this.paint = this.keep(new THREE.MeshPhysicalMaterial({ color: look.color, roughness: 0.34, metalness: 0.05, clearcoat: 0.7, clearcoatRoughness: 0.22 }));
    this.shell = this.keep(new THREE.MeshPhysicalMaterial({ color: "#f1eee5", roughness: 0.5, metalness: 0.02, clearcoat: 0.25, side: THREE.DoubleSide }));
    this.sun([9, 15, -11], 13, look.dark ? 1.9 : 2.7).target.position.set(-6, 0, 0);
    this.scene.add(new THREE.HemisphereLight("#ffffff", "#b9b6ab", look.dark ? 0.25 : 0.55));
    this.build();
    this.ground();
    this.scene.add(this.truck);
    this.set(look);
    for (const x of [1.35, BACK - 0.05]) for (const y of [0, TOP + 0.05]) for (const z of [-1.3, 1.3]) this.corners.push(new THREE.Vector3(x, y, z));
    this.hands();
  }

  private keep<T extends { dispose: () => void }>(x: T) {
    this.made.push(x);
    return x;
  }
  private mat(color: string, roughness = 0.6, metalness = 0) {
    return this.keep(new THREE.MeshStandardMaterial({ color, roughness, metalness }));
  }
  private put(g: THREE.BufferGeometry, m: THREE.Material | THREE.Material[], at: [number, number, number] = [0, 0, 0], into: THREE.Object3D = this.truck, shade = true) {
    const mesh = new THREE.Mesh(g, m);
    mesh.position.set(...at);
    mesh.castShadow = shade;
    mesh.receiveShadow = shade;
    into.add(mesh);
    return mesh;
  }

  private build() {
    const black = this.mat("#1a1a1c", 0.55, 0.1);
    const dark = this.mat("#2a2a2d", 0.7);
    const steel = this.mat("#b9bcc0", 0.28, 0.9);
    const chrome = this.mat("#e6e7e9", 0.16, 1);
    const glass = this.keep(new THREE.MeshPhysicalMaterial({ color: "#10161b", roughness: 0.06, metalness: 0.2, clearcoat: 1, envMapIntensity: 1.7 }));
    const amber = this.keep(new THREE.MeshStandardMaterial({ color: "#ffb340", emissive: "#ff9d1a", emissiveIntensity: 0.7 }));
    const red = this.keep(new THREE.MeshStandardMaterial({ color: "#e0301e", emissive: "#d0200f", emissiveIntensity: 0.8 }));
    const box = (x: number, y: number, z: number, r = 0.03) => (r ? new RoundedBoxGeometry(x, y, z, 3, Math.min(r, x / 2.05, y / 2.05, z / 2.05)) : new THREE.BoxGeometry(x, y, z));
    const both = (f: (side: 1 | -1) => void) => ([1, -1] as const).forEach(f);

    /* Cab */
    const cab = new THREE.Shape();
    cab.moveTo(-1.12, 0.98);
    cab.lineTo(-1.12, 3.62);
    cab.quadraticCurveTo(-1.1, 3.78, -0.92, 3.78);
    cab.quadraticCurveTo(0.35, 3.74, 0.7, 3.42);
    cab.quadraticCurveTo(0.78, 3.33, 0.82, 3.2);
    cab.lineTo(1.13, 2.08);
    cab.quadraticCurveTo(1.2, 1.7, 1.2, 1.02);
    cab.lineTo(1.2, 0.98);
    cab.lineTo(0.62, 0.98);
    cab.absarc(AXLES.steer, 0.55, 0.78, 0.55, Math.PI - 0.57, false);
    cab.closePath();
    this.put(pull(cab, WIDE, 0.09), this.paint);
    // Lower front: bumper with an air inlet
    const bumper = new THREE.Shape();
    bumper.moveTo(0.62, 0.98);
    bumper.lineTo(1.21, 0.98);
    bumper.quadraticCurveTo(1.27, 0.72, 1.18, 0.4);
    bumper.quadraticCurveTo(1.12, 0.3, 0.98, 0.3);
    bumper.lineTo(0.56, 0.3);
    bumper.closePath();
    this.put(pull(bumper, WIDE - 0.02, 0.07), this.paint);
    this.put(box(0.1, 0.24, 1.42, 0.05), black, [1.24, 0.5, 0]);
    this.put(box(0.05, 0.02, 1.36, 0), steel, [1.29, 0.5, 0]);
    this.put(box(0.12, 0.05, 2.3, 0.02), dark, [1.16, 0.96, 0]);

    // The wide screen and its shade
    const slope = Math.atan2(1.13 - 0.82, 3.2 - 2.08);
    const screen = new THREE.Shape();
    const sw = 1.09;
    screen.moveTo(-sw + 0.12, -0.57);
    screen.lineTo(sw - 0.12, -0.57);
    screen.quadraticCurveTo(sw, -0.57, sw, -0.44);
    screen.lineTo(sw - 0.04, 0.48);
    screen.quadraticCurveTo(sw - 0.05, 0.6, sw - 0.17, 0.6);
    screen.lineTo(-sw + 0.17, 0.6);
    screen.quadraticCurveTo(-sw + 0.05, 0.6, -sw + 0.04, 0.48);
    screen.lineTo(-sw, -0.44);
    screen.quadraticCurveTo(-sw, -0.57, -sw + 0.12, -0.57);
    const pane = this.put(new THREE.ExtrudeGeometry(screen, { depth: 0.02, bevelEnabled: true, bevelSize: 0.02, bevelThickness: 0.02, bevelSegments: 2 }), glass, [1.055, 2.66, 0]);
    pane.rotation.order = "YXZ";
    pane.rotation.set(-slope, Math.PI / 2, 0);
    for (const z of [-0.55, 0.12]) {
      const wiper = this.put(box(0.03, 0.03, 0.86, 0.01), black, [1.2, 2.2, z]);
      wiper.rotation.x = 0.1;
    }
    const shade = this.put(box(0.36, 0.05, 2.2, 0.02), this.keep(new THREE.MeshPhysicalMaterial({ color: "#1c2126", roughness: 0.15, transparent: true, opacity: 0.88 })), [0.98, 3.34, 0]);
    shade.rotation.z = -0.42;
    for (const z of [-0.72, -0.24, 0.24, 0.72]) this.put(box(0.05, 0.04, 0.16, 0.015), amber, [0.6, 3.6, z], this.truck, false);

    // Grille
    this.put(box(0.05, 0.86, 1.72, 0.12), black, [1.265, 1.52, 0]);
    for (let i = 0; i < 5; i++) this.put(box(0.04, 0.035, 1.56 - i * 0.05, 0.012), chrome, [1.3, 1.84 - i * 0.16, 0]);
    const badge = this.put(new THREE.CylinderGeometry(0.13, 0.13, 0.04, 40), chrome, [1.315, 1.68, 0]);
    badge.rotation.z = Math.PI / 2;
    const dot = this.put(new THREE.CylinderGeometry(0.075, 0.075, 0.05, 32), this.mat("#5a2ee6", 0.35), [1.318, 1.68, 0]);
    dot.rotation.z = Math.PI / 2;

    both((s) => {
      // Lamps
      this.put(box(0.12, 0.27, 0.42, 0.06), black, [1.26, 0.79, s * 0.98]);
      this.put(box(0.07, 0.13, 0.2, 0.05), this.lamps, [1.305, 0.79, s * 0.9], this.truck, false);
      this.put(box(0.07, 0.11, 0.12, 0.04), this.lamps, [1.3, 0.79, s * 1.09], this.truck, false);
      this.put(box(0.06, 0.03, 0.36, 0.012), this.lamps, [1.31, 0.9, s * 0.97], this.truck, false);
      this.put(box(0.05, 0.07, 0.24, 0.02), this.lamps, [1.265, 0.44, s * 0.95], this.truck, false);
      // Side window, door and handle
      const side = s * (WIDE / 2 + 0.002);
      const win = new THREE.Shape(flat([[-0.42, 2.12], [-0.42, 3.02], [0.6, 3.02], [0.88, 2.3], [0.86, 2.12]]).getPoints());
      const w = this.put(new THREE.ExtrudeGeometry(win, { depth: 0.012, bevelEnabled: true, bevelSize: 0.03, bevelThickness: 0.008, bevelSegments: 2 }), glass, [0, 0, side - 0.006]);
      w.castShadow = false;
      const seam = (x: number, y: number, lx: number, ly: number, turn = 0) => (this.put(box(lx, ly, 0.012, 0), dark, [x, y, side], this.truck, false).rotation.z = turn);
      seam(-0.52, 2.2, 0.014, 2.0);
      seam(0.97, 1.66, 0.014, 0.82);
      seam(0.8, 2.72, 0.014, 1.16, 0.27);
      seam(0.05, 3.2, 1.14, 0.014);
      seam(0.62, 1.24, 0.72, 0.014);
      this.put(box(0.2, 0.05, 0.04, 0.02), black, [-0.36, 1.92, side]);
      this.put(box(0.34, 0.14, 0.02, 0.03), black, [0.32, 1.86, side]);
      // Steps and the arch over the wheel
      for (const [y, x] of [[0.5, 0.78], [0.78, 0.78]]) this.put(box(0.38, 0.05, 0.12, 0.02), steel, [x, y, s * 1.19]);
      const arch = this.put(new THREE.TorusGeometry(0.73, 0.055, 10, 36, Math.PI * 0.74), dark, [AXLES.steer, 0.55, s * 1.23]);
      arch.rotation.z = Math.PI * 0.13;
      // Mirrors
      const arm = this.put(box(0.07, 0.07, 0.3, 0.02), black, [0.96, 3.05, s * 1.37]);
      arm.rotation.x = s * -0.1;
      this.put(box(0.17, 0.62, 0.22, 0.07), this.paint, [0.98, 2.74, s * 1.47]);
      this.put(box(0.02, 0.5, 0.17, 0.02), glass, [0.892, 2.74, s * 1.47]);
      // The wing that closes the gap to the trailer
      this.put(pull(flat([[-1.18, 1], [-1.18, 3.7], [-1.62, 3.82], [-1.62, 1]]), 0.05, 0.015), this.paint, [0, 0, s * 1.2]);
      this.put(box(0.05, 0.05, 0.03, 0.01), amber, [-0.75, 1.12, s * 1.27], this.truck, false);
    });
    // Roof wing
    const wing = new THREE.Shape();
    wing.moveTo(0.36, 3.7);
    wing.quadraticCurveTo(-0.3, 4.02, -1.5, 4.05);
    wing.lineTo(-1.5, 3.7);
    wing.closePath();
    this.put(pull(wing, 2.24, 0.06), this.paint);

    /* Frame of the tractor */
    this.put(box(5.0, 0.26, 0.86, 0.02), dark, [-2.4, 0.86, 0]);
    this.put(box(1.1, 0.14, 1.0, 0.05), black, [AXLES.drive + 0.1, 1.1, 0]);
    both((s) => {
      const tank = this.put(new RoundedBoxGeometry(1.25, 0.62, 0.62, 5, 0.16), steel, [-2.02, 0.76, s * 0.86]);
      tank.castShadow = true;
      for (const x of [-2.4, -1.64]) this.put(box(0.05, 0.66, 0.66, 0.02), black, [x, 0.76, s * 0.86]);
      const guard = this.put(new THREE.CylinderGeometry(0.62, 0.62, 0.62, 28, 1, true, Math.PI * 0.56, Math.PI * 0.88), this.keep(new THREE.MeshStandardMaterial({ color: "#1d1d1f", roughness: 0.8, side: THREE.DoubleSide })), [AXLES.drive, 0.54, s * 0.92]);
      guard.rotation.x = Math.PI / 2;
    });

    /* Trailer */
    const rail = this.mat("#8f9296", 0.42, 0.65);
    this.put(box(LONG, 0.14, WIDE - 0.02, 0.02), rail, [(FRONT + BACK) / 2, FLOOR - 0.07, 0]);
    this.put(box(LONG - 0.12, 0.02, WIDE - 0.1, 0), this.mat("#a58a63", 0.8), [(FRONT + BACK) / 2, FLOOR + 0.012, 0]);
    both((s) => this.put(box(LONG - 0.3, 0.34, 0.12, 0.02), dark, [(FRONT + BACK) / 2, 0.92, s * 0.45]));
    this.crate(rail, red, amber, box, both);
    both((s) => {
      // Landing legs, side guard, mudguards
      this.put(box(0.13, 0.74, 0.13, 0.02), rail, [-5.35, 0.62, s * 0.82]);
      this.put(box(0.3, 0.05, 0.3, 0.02), rail, [-5.35, 0.26, s * 0.82]);
      for (const y of [0.52, 0.82]) this.put(box(4.35, 0.12, 0.035, 0.012), rail, [-7.85, y, s * 1.2]);
      for (const x of [-9.8, -7.85, -5.9]) this.put(box(0.06, 0.62, 0.05, 0.01), dark, [x, 0.8, s * 1.17]);
      for (const x of AXLES.trailer) {
        const g = this.put(new THREE.CylinderGeometry(0.6, 0.6, 0.34, 24, 1, true, Math.PI * 0.62, Math.PI * 0.76), black, [x, 0.52, s * 1.06]);
        g.rotation.x = Math.PI / 2;
      }
    });
    // The bar at the back, with the lamps
    this.put(box(0.12, 0.16, 2.36, 0.03), rail, [BACK + 0.25, 0.5, 0]);
    both((s) => {
      this.put(box(0.06, 0.16, 0.5, 0.02), black, [BACK + 0.04, 0.93, s * 0.94]);
      this.put(box(0.05, 0.11, 0.26, 0.02), red, [BACK + 0.01, 0.93, s * 1.02], this.truck, false);
      this.put(box(0.05, 0.11, 0.1, 0.02), amber, [BACK + 0.01, 0.93, s * 0.8], this.truck, false);
    });

    /* Wheels */
    const tire = this.tire();
    const rubber = this.mat("#19191a", 0.88);
    const hub = this.mat("#c9ccd0", 0.3, 0.85);
    const wheel = (x: number, z: number, wide: number) => {
      const w = new THREE.Group();
      const t = this.put(tire, rubber, [0, 0, 0], w);
      t.scale.z = wide;
      this.rim(w, hub, dark, z > 0 ? 1 : -1, wide);
      w.position.set(x, R, z);
      this.truck.add(w);
      this.wheels.push(w);
    };
    both((s) => {
      wheel(AXLES.steer, s * 1.06, 0.34);
      wheel(AXLES.drive, s * 0.9, 0.62);
      for (const x of AXLES.trailer) wheel(x, s * 1.05, 0.38);
    });

    /* The cooling unit on the front of a fridge trailer */
    this.put(box(0.42, 1.5, 1.9, 0.1), this.mat("#eceae3", 0.45), [FRONT + 0.18, 3.02, 0], this.fridge);
    for (let i = 0; i < 6; i++) this.put(box(0.02, 0.05, 1.4, 0), dark, [FRONT + 0.4, 2.62 + i * 0.12, 0], this.fridge);
    this.truck.add(this.fridge, this.walls, this.cargo);
  }

  /** The box of the trailer: walls with light ribs, a roof, doors and our name. */
  private crate(rail: THREE.Material, red: THREE.Material, amber: THREE.Material, box: (x: number, y: number, z: number, r?: number) => THREE.BufferGeometry, both: (f: (side: 1 | -1) => void) => void) {
    const mid = (FRONT + BACK) / 2;
    const tall = TOP - FLOOR;
    const rib = this.mat("#dedad0", 0.55);
    this.put(box(0.06, tall, WIDE, 0.02), this.shell, [FRONT, FLOOR + tall / 2, 0], this.walls);
    this.put(box(LONG, 0.05, WIDE, 0.02), this.shell, [mid, TOP - 0.025, 0], this.walls);
    const name = this.keep(new THREE.MeshStandardMaterial({ map: this.keep(banner(this.look.dark)), transparent: true, roughness: 0.6 }));
    both((s) => {
      this.put(box(LONG, tall, 0.05, 0.02), this.shell, [mid, FLOOR + tall / 2, s * (WIDE / 2 - 0.025)], this.walls);
      for (let i = 1; i < 11; i++) this.put(box(0.022, tall - 0.22, 0.012, 0), rib, [FRONT - (LONG / 11) * i, FLOOR + tall / 2, s * (WIDE / 2 + 0.004)], this.walls, false);
      this.put(box(LONG + 0.02, 0.1, 0.05, 0.015), rail, [mid, TOP - 0.04, s * (WIDE / 2 - 0.005)], this.walls);
      this.put(box(LONG + 0.02, 0.12, 0.05, 0.015), rail, [mid, FLOOR + 0.05, s * (WIDE / 2 - 0.005)], this.walls);
      const sign = this.put(new THREE.PlaneGeometry(5.6, 1.4), name, [mid + 1.5, FLOOR + tall / 2 + 0.06, s * (WIDE / 2 + 0.014)], this.walls, false);
      sign.rotation.y = s > 0 ? 0 : Math.PI;
      for (let i = 0; i < 6; i++) this.put(box(0.1, 0.045, 0.02, 0.008), amber, [FRONT - 1 - i * 2.35, FLOOR - 0.07, s * (WIDE / 2)], this.truck, false);
      // Back doors with their bars
      this.put(box(0.05, tall - 0.08, WIDE / 2 - 0.03, 0.02), this.shell, [BACK, FLOOR + tall / 2, (s * WIDE) / 4], this.walls);
      for (const z of [0.28, 0.86]) {
        const bar = this.put(new THREE.CylinderGeometry(0.018, 0.018, tall - 0.2, 8), rail, [BACK - 0.05, FLOOR + tall / 2, s * z], this.walls);
        bar.castShadow = false;
      }
      this.put(box(0.03, 0.06, 0.16, 0.01), red, [BACK - 0.02, TOP - 0.08, s * 1.08], this.walls, false);
    });
  }

  /** A tire, one wide, turned on a lathe. */
  private tire() {
    const p: [number, number][] = [[0.29, -0.42], [0.36, -0.5], [0.45, -0.49], [0.492, -0.4], [R, -0.3], [R, 0.3], [0.492, 0.4], [0.45, 0.49], [0.36, 0.5], [0.29, 0.42]];
    const g = new THREE.LatheGeometry(p.map(([x, y]) => new THREE.Vector2(x, y)), 48);
    g.rotateX(Math.PI / 2);
    return g;
  }
  private rim(into: THREE.Object3D, metal: THREE.Material, dark: THREE.Material, side: number, wide: number) {
    const face = side * (wide / 2);
    const turn = (g: THREE.BufferGeometry) => g.rotateX(Math.PI / 2);
    this.put(turn(new THREE.CylinderGeometry(0.3, 0.3, wide * 0.8, 32, 1, true)), metal, [0, 0, 0], into);
    this.put(turn(new THREE.CylinderGeometry(0.29, 0.29, 0.03, 32)), metal, [0, 0, face * 0.72], into);
    this.put(turn(new THREE.CylinderGeometry(0.1, 0.13, 0.12, 24)), metal, [0, 0, face * 0.8], into);
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      this.put(turn(new THREE.CylinderGeometry(0.036, 0.036, 0.034, 12)), dark, [Math.cos(a) * 0.215, Math.sin(a) * 0.215, face * 0.735], into, false);
    }
  }

  private ground() {
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(90, 60), this.keep(new THREE.ShadowMaterial({ opacity: this.look.dark ? 0.55 : 0.2 })));
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    this.scene.add(floor);
    // Soft darkness right under the truck
    const c = document.createElement("canvas");
    c.width = 256;
    c.height = 64;
    const g = c.getContext("2d")!;
    g.filter = "blur(9px)";
    g.fillStyle = `rgb(0 0 0 / ${this.look.dark ? 0.6 : 0.3})`;
    g.fillRect(20, 18, 216, 28);
    const under = new THREE.Mesh(new THREE.PlaneGeometry(LONG + 6.6, 4.6), this.keep(new THREE.MeshBasicMaterial({ map: this.keep(new THREE.CanvasTexture(c)), transparent: true, depthWrite: false })));
    under.rotation.x = -Math.PI / 2;
    under.position.set((1.3 + BACK) / 2, 0.006, 0);
    this.scene.add(under);
    const paint = this.keep(new THREE.MeshBasicMaterial({ color: this.look.dark ? "#4b4b46" : "#cfcfc6", transparent: true, opacity: 0.85 }));
    const dash = new THREE.PlaneGeometry(2.6, 0.12);
    for (let i = 0; i < 7; i++) {
      const m = new THREE.Mesh(dash, paint);
      m.rotation.x = -Math.PI / 2;
      m.position.set(6 - i * 5, 0.004, -2.25);
      this.dashes.push(m);
      this.scene.add(m);
    }
  }

  private goods?: Record<"wood" | "first" | "cold" | "here", THREE.Material> & { paper: THREE.Material[] };
  /** The pallets stand two by two, number 1 behind the cab on the left. */
  private load(pallets: Pallet[], picked?: number) {
    for (const m of [...this.cargo.children] as THREE.Mesh[]) {
      m.geometry.dispose();
      this.cargo.remove(m);
    }
    if (!pallets.length) return;
    const { wood, paper, first, cold, here } = (this.goods ??= {
      wood: this.mat("#b98f5a", 0.85),
      paper: [this.mat("#d9c19a", 0.8), this.mat("#cfb58b", 0.8), this.mat("#e0cba8", 0.8)],
      first: this.mat("#7552f2", 0.5),
      cold: this.mat("#bcd8de", 0.45),
      here: this.mat("#cdf353", 0.45),
    });
    const heavy = Math.max(...pallets.map((p) => p.kg));
    for (const p of pallets) {
      const row = Math.floor((p.slot - 1) / 2);
      const x = FRONT - 0.62 - row * 1.02;
      const z = p.slot % 2 ? -0.6 : 0.6;
      const h = 1.05 + 0.75 * (p.kg / heavy);
      this.put(new THREE.BoxGeometry(0.94, 0.14, 1.14), wood, [x, FLOOR + 0.09, z], this.cargo);
      this.put(new RoundedBoxGeometry(0.92, h, 1.12, 2, 0.03), p.slot === picked ? here : p.priority ? first : this.look.cold ? cold : paper[p.slot % 3], [x, FLOOR + 0.16 + h / 2, z], this.cargo);
    }
  }

  set(look: TruckLook) {
    this.look = look;
    this.paint.color.set(look.color);
    this.fridge.visible = look.cold;
    this.lamps.emissiveIntensity = look.moving ? 2.6 : 0.35;
    this.open = !!look.pallets;
    this.shell.transparent = this.open;
    this.shell.opacity = this.open ? 0.1 : 1;
    this.shell.depthWrite = !this.open;
    this.walls.traverse((o) => {
      if (o instanceof THREE.Mesh) {
        o.userData.shade ??= o.castShadow;
        o.castShadow = !this.open && o.userData.shade;
        if ((o.material as THREE.MeshStandardMaterial).map) o.visible = !this.open;
      }
    });
    this.load(look.pallets ?? [], look.picked);
    this.wake();
  }

  /** Turn it with a finger or the mouse. A page can still be scrolled up and down over it. */
  private hands() {
    const el = this.box;
    const opts = { signal: this.off.signal };
    el.addEventListener("pointerdown", (e) => {
      if ((e.target as HTMLElement).closest("button, a, input")) return;
      this.held = { x: e.clientX, y: e.clientY, yaw: this.aim.yaw, lift: this.aim.lift };
      el.setPointerCapture(e.pointerId);
    }, opts);
    el.addEventListener("pointermove", (e) => {
      if (!this.held) return;
      this.touched = true;
      this.turn(this.held.yaw + (e.clientX - this.held.x) * 0.35, this.held.lift + (e.pointerType === "mouse" ? (e.clientY - this.held.y) * 0.15 : 0));
    }, opts);
    for (const end of ["pointerup", "pointercancel"] as const) el.addEventListener(end, () => (this.held = null), opts);
  }
  private readonly off = new AbortController();
  private turn(yaw: number, lift: number) {
    this.aim = { yaw, lift: Math.max(2, Math.min(58, lift)) };
    this.wake();
  }
  /** Turn by some degrees, for the buttons. */
  spin(by: number) {
    this.touched = true;
    this.turn(this.aim.yaw + by, this.aim.lift);
  }

  protected step(t: number, dt: number) {
    const sway = this.still || this.touched ? 0 : Math.sin(t * 0.32) * 5;
    const soft = this.still ? 1 : 1 - Math.exp(-dt * 5);
    this.yaw += (this.aim.yaw + sway - this.yaw) * soft;
    this.lift += (this.aim.lift - this.lift) * soft;
    if (this.look.moving && !this.still) {
      for (const w of this.wheels) w.rotation.z -= dt * 7;
      for (const d of this.dashes) {
        d.position.x -= dt * 9;
        if (d.position.x < -27) d.position.x += 35;
      }
      this.truck.position.y = Math.sin(t * 9) * 0.004;
    }
    for (const d of this.dashes) d.visible = this.look.moving;
    this.frameIt();
  }

  private readonly mid = new THREE.Vector3(-7, 1.9, 0);
  private readonly probe = new THREE.Vector3();
  /** Stands as far away as needed, so the whole truck is always in the picture. */
  private frameIt() {
    const cam = this.camera;
    const yaw = THREE.MathUtils.degToRad(this.yaw);
    const lift = THREE.MathUtils.degToRad(this.lift);
    const dir = new THREE.Vector3(Math.cos(yaw) * Math.cos(lift), Math.sin(lift), Math.sin(yaw) * Math.cos(lift));
    const right = new THREE.Vector3();
    const up = new THREE.Vector3();
    this.mid.set(-7, 1.9, 0);
    let far = 26;
    for (let i = 0; i < 7; i++) {
      cam.position.copy(this.mid).addScaledVector(dir, far);
      cam.lookAt(this.mid);
      cam.updateMatrixWorld();
      let l = 9, r = -9, b = 9, u = -9;
      for (const c of this.corners) {
        this.probe.copy(c).project(cam);
        l = Math.min(l, this.probe.x);
        r = Math.max(r, this.probe.x);
        b = Math.min(b, this.probe.y);
        u = Math.max(u, this.probe.y);
      }
      const high = Math.tan(THREE.MathUtils.degToRad(cam.fov / 2)) * far;
      right.setFromMatrixColumn(cam.matrixWorld, 0);
      up.setFromMatrixColumn(cam.matrixWorld, 1);
      this.mid.addScaledVector(right, ((l + r) / 2) * high * cam.aspect).addScaledVector(up, ((b + u) / 2) * high);
      far *= Math.max((r - l) / 1.84, (u - b) / 1.72);
    }
  }

  override close() {
    this.off.abort();
    for (const m of this.made) m.dispose();
    super.close();
  }
}
