import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { ROOMS } from "@/lib/names";
import type { Room } from "@/lib/types";
import { Stage } from "./stage";

const SIZE = 3.2;
const DEEP = 3.4;
const HALL = 2.8;
const WALL = 1.15;
type Cell = { id: string; group: THREE.Group; floor: THREE.MeshStandardMaterial; lamp: THREE.MeshStandardMaterial; patient: THREE.Group; staff: THREE.Group; label: THREE.Vector3; state: string };
export type Spot = { id: string; x: number; y: number };

const paint = (color: string, rough = 0.75) => new THREE.MeshStandardMaterial({ color, roughness: rough });

/** The clinic from above, without a roof. Two rows of rooms, a hall between them, and the people who are in it now. */
export class ClinicStage extends Stage {
  private readonly world = new THREE.Group();
  private readonly cells: Cell[] = [];
  private readonly waiting = new THREE.Group();
  private readonly look = { angle: -0.5, to: -0.5 };
  private wide = 14;
  private picked = "";
  private readonly colors: { floor: string; wall: string; ink: string };
  private readonly parts = { wall: paint("#fff"), linen: paint("#fdfefd", 0.9), steel: paint("#b7c2bc", 0.4), skin: paint("#d9a988", 0.8), gown: paint("#8fb7e6", 0.85), coat: paint("#0b5d41", 0.8), visitor: paint("#c98412", 0.85), dark: paint("#20302a", 0.6) };

  constructor(box: HTMLElement, rooms: Room[], dark: boolean, private readonly onSpots: (spots: Spot[]) => void) {
    super(box);
    this.renderer.toneMapping = THREE.NoToneMapping;
    this.colors = dark ? { floor: "#22302a", wall: "#50635a", ink: "#17211d" } : { floor: "#e6eee9", wall: "#ffffff", ink: "#a9cdb9" };
    this.parts.wall.color.set(this.colors.wall);
    this.scene.environmentIntensity = dark ? 0.35 : 0.42;
    this.sun([7, 14, 8], 14, dark ? 1.6 : 1.55);
    this.scene.add(this.world);
    this.build(rooms);
    box.addEventListener("pointerdown", this.grab);
  }

  private block(w: number, h: number, d: number, m: THREE.Material, at: [number, number, number], to: THREE.Object3D, round = 0.04) {
    const mesh = new THREE.Mesh(new RoundedBoxGeometry(w, h, d, 2, Math.min(round, w / 2, h / 2, d / 2)), m);
    mesh.position.set(...at);
    mesh.castShadow = mesh.receiveShadow = true;
    to.add(mesh);
    return mesh;
  }

  /** A simple standing or sitting figure. */
  private person(clothes: THREE.Material, tall = 0.62) {
    const g = new THREE.Group();
    const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.17, tall * 0.62, 6, 14), clothes);
    body.position.y = tall * 0.31 + 0.17;
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.135, 18, 14), this.parts.skin);
    head.position.y = tall * 0.62 + 0.48;
    body.castShadow = head.castShadow = true;
    g.add(body, head);
    return g;
  }

  private build(rooms: Room[]) {
    const row = Math.ceil(rooms.length / 2);
    const length = row * SIZE;
    this.wide = length + 3.4;
    const ground = new THREE.Mesh(new RoundedBoxGeometry(length + 3.8, 0.3, DEEP * 2 + HALL + 0.7, 3, 0.14), paint(this.colors.ink, 0.9));
    ground.position.set(-1.35, -0.16, 0);
    ground.receiveShadow = true;
    this.world.add(ground);
    rooms.forEach((r, i) => {
      const back = i < row;
      const g = new THREE.Group();
      g.position.set((i % row) * SIZE - length / 2 + SIZE / 2, 0, (back ? -1 : 1) * (HALL / 2 + DEEP / 2));
      if (!back) g.rotation.y = Math.PI;
      this.world.add(g);
      const floor = paint(this.colors.floor, 0.95);
      this.block(SIZE - 0.1, 0.06, DEEP - 0.08, floor, [0, 0.03, 0], g).userData.room = r.id;
      const w = this.parts.wall;
      this.block(SIZE, WALL, 0.1, w, [0, WALL / 2, -DEEP / 2], g);
      this.block(0.1, WALL, DEEP, w, [-SIZE / 2, WALL / 2, 0], g);
      this.block(0.1, WALL, DEEP, w, [SIZE / 2, WALL / 2, 0], g);
      const door = 1.1;
      this.block(SIZE - door - 0.1, WALL, 0.1, w, [-door / 2, WALL / 2, DEEP / 2], g);
      const lamp = new THREE.MeshStandardMaterial({ color: "#fff", emissive: "#fff", emissiveIntensity: 0.55, roughness: 0.4 });
      this.block(door - 0.1, 0.1, 0.14, lamp, [SIZE / 2 - door / 2, WALL - 0.02, DEEP / 2], g);
      this.furnish(g, r.kind);
      const patient = this.person(this.parts.gown, 0.7);
      patient.rotation.set(-Math.PI / 2, 0, 0);
      patient.position.set(-0.65, 0.72, 0.5);
      const staff = this.person(this.parts.coat, 0.85);
      staff.position.set(0.55, 0.06, 0.1);
      g.add(patient, staff);
      this.cells.push({ id: r.id, group: g, floor, lamp, patient, staff, state: "", label: new THREE.Vector3(g.position.x, WALL + 0.55, g.position.z - (back ? 1 : -1) * 0.4) });
    });
    // The front desk, at the open end of the hall.
    const desk = new THREE.Group();
    desk.position.set(-length / 2 - 1.5, 0, 0);
    this.world.add(desk);
    this.block(0.55, 0.75, 2.4, this.parts.coat, [0.1, 0.37, 0], desk, 0.12);
    this.block(0.75, 0.07, 2.6, this.parts.linen, [0.1, 0.79, 0], desk, 0.03);
    this.block(0.07, 0.36, 0.55, this.parts.dark, [0.05, 1.02, 0.4], desk, 0.02);
    const clerk = this.person(this.parts.dark, 0.85);
    clerk.position.set(-0.6, 0, -0.1);
    desk.add(clerk);
    for (let i = 0; i < 6; i++) this.block(0.5, 0.36, 0.5, this.parts.steel, [-length / 2 - 2.05 + (i % 3) * 0.72, 0.18, (i < 3 ? -1 : 1) * (HALL / 2 + 1.55)], this.world, 0.1);
    this.world.add(this.waiting);
    this.set(rooms, 0);
  }

  private furnish(g: THREE.Group, kind: string) {
    const { linen, steel, dark } = this.parts;
    if (/IMAG|SCAN|MRI/.test(kind)) {
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.62, 0.27, 20, 40), linen);
      ring.position.set(-0.65, 0.84, -0.75);
      ring.castShadow = true;
      g.add(ring);
      this.block(0.62, 0.12, 2.3, steel, [-0.65, 0.6, 0.05], g);
    } else if (/LAB/.test(kind)) {
      this.block(2.4, 0.7, 0.6, linen, [0, 0.35, -1.25], g);
      this.block(0.34, 0.42, 0.34, dark, [0.7, 0.92, -1.25], g);
      for (let i = 0; i < 4; i++) this.block(0.1, 0.24, 0.1, steel, [-0.8 + i * 0.22, 0.82, -1.25], g, 0.05);
      this.block(0.7, 0.5, 1.7, linen, [-0.65, 0.31, 0.15], g, 0.1);
    } else {
      this.block(0.78, 0.5, 2, linen, [-0.65, 0.31, -0.25], g, 0.1);
      this.block(0.6, 0.12, 0.42, steel, [-0.65, 0.6, -0.95], g, 0.05);
      this.block(0.9, 0.62, 0.42, steel, [0.85, 0.31, -1.35], g, 0.05);
    }
  }

  /** The rooms as they are now, and how many people sit at the front. */
  set(rooms: Room[], queue: number) {
    for (const r of rooms) {
      const c = this.cells.find((x) => x.id === r.id);
      if (!c) continue;
      c.state = r.state;
      const color = ROOMS[r.state]?.color ?? "#9aa8a1";
      c.lamp.color.set(color);
      c.lamp.emissive.set(color);
      c.patient.visible = r.state === "BUSY";
      c.staff.visible = r.state === "BUSY" && !!r.staffName;
    }
    this.tint();
    this.waiting.clear();
    const row = Math.ceil(this.cells.length / 2) * SIZE;
    for (let i = 0; i < Math.min(6, queue); i++) {
      const p = this.person(this.parts.visitor, 0.6);
      p.position.set(-row / 2 - 2.05 + (i % 3) * 0.72, 0.22, (i < 3 ? -1 : 1) * (HALL / 2 + 1.55));
      this.waiting.add(p);
    }
    this.wake();
  }
  pick(id: string) {
    this.picked = id;
    this.tint();
    this.wake();
  }
  private tint() {
    for (const c of this.cells) c.floor.color.set(this.colors.floor).lerp(new THREE.Color(ROOMS[c.state]?.color ?? "#9aa8a1"), c.id === this.picked ? 0.75 : 0.2);
  }

  private readonly grab = (e: PointerEvent) => {
    const { clientX } = e;
    const { to } = this.look;
    const move = (m: PointerEvent) => {
      this.look.to = Math.max(-1.1, Math.min(1.1, to + (m.clientX - clientX) * 0.004));
      if (this.still) this.look.angle = this.look.to;
      this.wake();
    };
    const up = () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      window.removeEventListener("pointercancel", up);
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
    window.addEventListener("pointercancel", up);
  };

  protected override resized(aspect: number) {
    this.camera.fov = 26;
    // Far enough that the whole floor fits, on a wide screen and on a phone.
    const half = Math.tan((this.camera.fov * Math.PI) / 360);
    const far = Math.max((this.wide * 0.62) / (half * aspect), 8.2 / half) * 1.02;
    this.camera.userData.far = far;
  }
  protected step(t: number) {
    this.look.angle += (this.look.to - this.look.angle) * 0.12;
    const far = (this.camera.userData.far as number) ?? 30;
    this.camera.position.set(Math.sin(this.look.angle) * far * 0.68, far * 0.7, Math.cos(this.look.angle) * far * 0.68);
    this.camera.lookAt(-1.35, -0.3, 0);
    if (!this.still) {
      this.cells.forEach((c, i) => {
        c.staff.position.x = 0.55 + Math.sin(t * 0.5 + i * 2) * 0.12;
        c.staff.rotation.y = Math.sin(t * 0.4 + i) * 0.5 - 0.9;
        if (c.state === "CLEANING") c.lamp.emissiveIntensity = 0.5 + Math.sin(t * 3 + i) * 0.3;
      });
    }
    this.camera.updateMatrixWorld();
    const { clientWidth: w, clientHeight: h } = this.renderer.domElement;
    this.onSpots(this.cells.map((c) => { const v = c.label.clone().project(this.camera); return { id: c.id, x: ((v.x + 1) / 2) * w, y: ((1 - v.y) / 2) * h }; }));
  }
  override close() {
    this.box.removeEventListener("pointerdown", this.grab);
    super.close();
  }
}
