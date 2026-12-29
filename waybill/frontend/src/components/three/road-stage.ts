import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import scene from "@/gen/scene.json";
import { COAST } from "./coast";
import { Stage } from "./stage";

/*
 * The north of Morocco as a model on a table: white land in an empty sea, black roads, one red jam.
 * One unit is a tenth of a degree, about 11 km. North is -z.
 */
export type Choice = "ask" | "turn" | "stay";
/** Where the truck is on its drive. */
export type Moment = { minutes: number; km: number; stands: boolean; done: boolean };
/** The part of the box where the drive has to be, from 0 to 1. The rest belongs to the words. */
export type Room = { left: number; right: number; top: number; bottom: number };

/** The truck is a toy: on the scale of the map it would not be seen. */
const SIZE = 0.84;
const MID = { lng: -6.4, lat: 34.7 };
const EAST = Math.cos((34.9 * Math.PI) / 180) * 10;
const put = ([lng, lat]: number[], y = 0) => new THREE.Vector3((lng - MID.lng) * EAST, y, -(lat - MID.lat) * 10);

const LOOKS = {
  light: { land: "#fcfcfa", side: "#d6d6ce", road: "#cfcfc6", ink: "#1b1b19", jam: "#dc4530", brand: "#5a2ee6", town: "#ffffff", box: "#cdf353", shade: 0.2, sun: 3.1, sky: 0.9 },
  dark: { land: "#2a2a28", side: "#1b1b1a", road: "#4b4b46", ink: "#eeeee9", jam: "#ee6a54", brand: "#8f70f5", town: "#191918", box: "#c3e94b", shade: 0.6, sun: 2.1, sky: 1.1 },
};
type Look = (typeof LOOKS)["light"];

/** A flat band along a line, soft in the bends. Parts of it can be shown alone. */
class Band {
  readonly mesh: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
  readonly spots: THREE.Vector3[];
  constructor(line: THREE.Vector3[], wide: number, y: number, color: string, dash = 0) {
    const curve = new THREE.CatmullRomCurve3(line, false, "centripetal");
    const n = Math.max(8, Math.round(curve.getLength() * 14));
    this.spots = curve.getSpacedPoints(n);
    const at = new Float32Array((n + 1) * 6);
    const faces: number[] = [];
    this.spots.forEach((p, i) => {
      const to = this.spots[Math.min(n, i + 1)].clone().sub(this.spots[Math.max(0, i - 1)]).setY(0).normalize();
      const [dx, dz] = [(-to.z * wide) / 2, (to.x * wide) / 2];
      at.set([p.x + dx, y, p.z + dz, p.x - dx, y, p.z - dz], i * 6);
      if (i === n) return;
      const gap = dash && Math.floor(i / dash) % 2; // a gap keeps its place in the list, so only() still counts right
      faces.push(...(gap ? [0, 0, 0, 0, 0, 0] : [i * 2, i * 2 + 2, i * 2 + 1, i * 2 + 1, i * 2 + 2, i * 2 + 3]));
    });
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(at, 3));
    g.setIndex(faces);
    this.mesh = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide, toneMapped: false }));
  }
  /** Shows the band only from one part of it to another. */
  only(from: number, to: number) {
    const n = this.spots.length - 1;
    const a = Math.round(Math.max(0, from) * n);
    this.mesh.geometry.setDrawRange(a * 6, Math.max(0, Math.round(Math.min(1, to) * n) - a) * 6);
  }
  /** How far along the point is, from 0 to 1. It never looks back behind `after`. */
  find(p: THREE.Vector3, after = 0) {
    let [best, away] = [after, Infinity];
    const n = this.spots.length - 1;
    for (let i = Math.floor(after * n); i <= n; i++) {
      const d = (this.spots[i].x - p.x) ** 2 + (this.spots[i].z - p.z) ** 2;
      if (d < away) [best, away] = [i / n, d];
      else if (d > away + 4) break;
    }
    return best;
  }
  at(part: number) {
    const n = this.spots.length - 1;
    const x = Math.min(Math.max(part, 0), 1) * n;
    const i = Math.min(Math.floor(x), n - 1);
    return this.spots[i].clone().lerp(this.spots[i + 1], x - i);
  }
}

type Drive = { band: Band; notes: { min: number; km: number; part: number }[]; minutes: number };
type Side = "left" | "right" | "under";
const TOWNS: Record<string, [side: Side, main: boolean]> = { Casablanca: ["right", false], Rabat: ["under", true], "Kénitra": ["right", true], Larache: ["left", true], Tangier: ["right", true], "Meknès": ["right", false], "Fès": ["right", false], "Tétouan": ["right", false] };

export class RoadStage extends Stage {
  private readonly look: Look;
  private readonly drives: Record<"turn" | "stay", Drive>;
  private readonly hint: Band;
  private readonly trail: Record<"turn" | "stay", Band>;
  private readonly cab = new THREE.Group();
  private readonly trailer = new THREE.Group();
  private readonly labels: { el: HTMLElement; at: THREE.Vector3 }[] = [];
  private readonly frameOf: THREE.Vector3[];
  private readonly parts: [off: number, on: number];
  private choice: Choice = "ask";
  private minutes = 0;
  private told = -1;
  private lean = { x: 0, y: 0, tx: 0, ty: 0 };
  private rise = 1;
  private readonly off = new AbortController();

  constructor(box: HTMLElement, dark: boolean, private readonly room: (w: number, h: number) => Room, private readonly tell: (m: Moment) => void) {
    super(box);
    this.look = dark ? LOOKS.dark : LOOKS.light;
    this.renderer.toneMapping = THREE.NeutralToneMapping;
    this.scene.environmentIntensity = dark ? 0.25 : 0.4;
    this.camera.near = 2;
    this.sun([-13, 15, 9], 22, this.look.sun).color.set("#ffffff");
    this.scene.add(new THREE.HemisphereLight("#ffffff", "#d8d8d0", this.look.sky));
    this.land();

    for (const r of scene.roads) this.scene.add(new Band(r.line.map((p) => put(p)), 0.07, 0.012, this.look.road).mesh);
    const drive = (d: typeof scene.turn, y: number): Drive => {
      const band = new Band(d.line.map((p) => put(p)), 0.15, y, this.look.ink);
      let part = 0;
      return { band, minutes: d.minutes, notes: d.notes.map(([min, km, lng, lat]) => ({ min, km, part: (part = band.find(put([lng, lat]), part)) })) };
    };
    this.drives = { stay: drive(scene.stay, 0.024), turn: drive(scene.turn, 0.024) };
    const jam = new Band(scene.roads.find((r) => r.jam)!.line.map((p) => put(p)), 0.24, 0.036, this.look.jam);
    const town = (name: string) => put(scene.towns.find((t) => t.name === name)!.at);
    const { band } = this.drives.turn;
    const leaves = band.find(town(scene.off));
    this.parts = [leaves, band.find(town(scene.on), leaves)];
    this.hint = new Band(scene.turn.line.map((p) => put(p)), 0.16, 0.03, this.look.brand, 3);
    this.trail = { turn: new Band(scene.turn.line.map((p) => put(p)), 0.2, 0.042, this.look.brand), stay: new Band(scene.stay.line.map((p) => put(p)), 0.2, 0.042, this.look.brand) };
    this.scene.add(this.drives.stay.band.mesh, band.mesh, jam.mesh, this.hint.mesh, this.trail.turn.mesh, this.trail.stay.mesh);
    this.queue(jam);
    this.truck();
    this.frameOf = [this.drives.stay, this.drives.turn].flatMap((d) => d.band.spots.filter((_, i) => i % 20 === 0));

    for (const t of scene.towns) if (TOWNS[t.name]) this.town(t.name, put(t.at), ...TOWNS[t.name]);
    this.label("A5", jam.at(0.5), "bad", "left");
    this.label(scene.via, band.at((this.parts[0] + this.parts[1]) / 2), "brand", "right");
    this.show();
    box.addEventListener("pointermove", (e) => {
      if (e.pointerType !== "mouse") return;
      const r = box.getBoundingClientRect();
      Object.assign(this.lean, { tx: (e.clientX - r.left) / r.width - 0.5, ty: (e.clientY - r.top) / r.height - 0.5 });
    }, { signal: this.off.signal });
  }

  private land() {
    const top = new THREE.MeshStandardMaterial({ color: this.look.land, roughness: 0.95 });
    const side = new THREE.MeshStandardMaterial({ color: this.look.side, roughness: 1 });
    for (const ring of COAST) {
      const shape = new THREE.Shape(ring.map((p) => { const v = put(p); return new THREE.Vector2(v.x, -v.z); }));
      const g = new THREE.ExtrudeGeometry(shape, { depth: 0.5, bevelEnabled: false });
      g.rotateX(-Math.PI / 2);
      g.translate(0, -0.5, 0);
      const m = new THREE.Mesh(g, [top, side]);
      m.receiveShadow = m.castShadow = true;
      this.scene.add(m);
    }
    const sea = new THREE.Mesh(new THREE.PlaneGeometry(160, 120), new THREE.ShadowMaterial({ opacity: this.look.shade }));
    sea.rotation.x = -Math.PI / 2;
    sea.position.y = -0.5;
    sea.receiveShadow = true;
    this.scene.add(sea);
  }

  /** The cars that stand in the jam, in two lanes. */
  private queue(jam: Band) {
    const n = 26;
    const cars = new THREE.InstancedMesh(new RoundedBoxGeometry(0.2, 0.12, 0.11, 2, 0.03), new THREE.MeshStandardMaterial({ roughness: 0.4 }), n);
    const paint = ["#1b1b19", "#f4f4ef", "#8d8d86", "#5f5f59", "#d9d9d1"];
    const [m, turn] = [new THREE.Matrix4(), new THREE.Quaternion()];
    for (let i = 0; i < n; i++) {
      const part = 0.05 + (Math.floor(i / 2) / (n / 2)) * 0.88 + ((i * 7) % 5) * 0.004;
      const p = jam.at(part);
      const to = jam.at(part + 0.02).sub(p).normalize();
      turn.setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.atan2(-to.z, to.x));
      const lane = i % 2 ? 0.085 : -0.085;
      cars.setMatrixAt(i, m.compose(new THREE.Vector3(p.x - to.z * lane, 0.1, p.z + to.x * lane), turn, new THREE.Vector3(1, 1, 1)));
      cars.setColorAt(i, new THREE.Color(paint[(i * 3) % 5]));
    }
    cars.castShadow = true;
    this.scene.add(cars);
  }

  private truck() {
    const violet = new THREE.MeshPhysicalMaterial({ color: "#5a2ee6", roughness: 0.35, clearcoat: 0.6 });
    const white = new THREE.MeshPhysicalMaterial({ color: this.look.box, roughness: 0.5, clearcoat: 0.3 });
    const black = new THREE.MeshStandardMaterial({ color: "#161616", roughness: 0.6 });
    const glass = new THREE.MeshPhysicalMaterial({ color: "#0f151a", roughness: 0.1, clearcoat: 1 });
    const add = (into: THREE.Group, size: [number, number, number], at: [number, number, number], m: THREE.Material, r = 0.05) => {
      const mesh = new THREE.Mesh(new RoundedBoxGeometry(...size, 3, Math.min(r, ...size.map((s) => s / 2.1))), m);
      mesh.position.set(...at);
      mesh.castShadow = true;
      into.add(mesh);
    };
    const wheels = (into: THREE.Group, at: number[]) => {
      for (const x of at) for (const z of [-0.25, 0.25]) {
        const w = new THREE.Mesh(new THREE.CylinderGeometry(0.105, 0.105, 0.1, 20).rotateX(Math.PI / 2), black);
        w.position.set(x, 0.105, z);
        into.add(w);
      }
    };
    add(this.cab, [0.5, 0.66, 0.6], [0.02, 0.45, 0], violet, 0.09);
    add(this.cab, [0.06, 0.24, 0.52], [0.26, 0.56, 0], glass, 0.03);
    add(this.cab, [0.9, 0.08, 0.34], [-0.28, 0.17, 0], black, 0.02);
    wheels(this.cab, [0.08, -0.52]);
    add(this.trailer, [1.6, 0.66, 0.62], [-0.62, 0.56, 0], white, 0.04);
    add(this.trailer, [1.6, 0.05, 0.64], [-0.62, 0.24, 0], violet, 0.02);
    wheels(this.trailer, [-0.98, -1.22]);
    for (const part of [this.cab, this.trailer]) part.scale.setScalar(SIZE);
    this.scene.add(this.cab, this.trailer);
  }

  private label(text: string, at: THREE.Vector3, tone: "town" | "small" | "bad" | "brand", side: Side) {
    const el = document.createElement("span");
    el.className = "road-label";
    el.dataset.tone = tone;
    el.dataset.side = side;
    el.append(Object.assign(document.createElement("span"), { textContent: text }));
    this.box.append(el);
    this.labels.push({ el, at });
  }
  private town(name: string, at: THREE.Vector3, side: Side, main: boolean) {
    const [r, y] = [main ? 0.17 : 0.11, 0.05];
    const ring = new THREE.Mesh(new THREE.CylinderGeometry(r, r, y, 32), new THREE.MeshBasicMaterial({ color: main ? this.look.ink : this.look.road, toneMapped: false }));
    const dot = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.6, r * 0.6, y, 32), new THREE.MeshBasicMaterial({ color: this.look.town, toneMapped: false }));
    ring.position.copy(at).setY(y / 2 + 0.03);
    dot.position.copy(at).setY(y / 2 + 0.04);
    this.scene.add(ring, dot);
    this.label(name, at, main ? "town" : "small", side);
  }

  /** The visitor decides. The drive starts at the beginning. */
  go(choice: Choice) {
    this.choice = choice;
    this.minutes = this.still && choice !== "ask" ? Infinity : 0;
    this.told = -1;
    this.show();
    this.wake();
  }

  /** The place on the drive for a moment: minutes, kilometres and the part of the line. */
  private where(d: Drive, min: number) {
    const last = d.notes[d.notes.length - 1];
    if (min >= last.min) return { ...last, stands: false };
    let i = 1;
    while (d.notes[i].min < min) i++;
    const [a, b] = [d.notes[i - 1], d.notes[i]];
    const f = (min - a.min) / (b.min - a.min);
    return { min, km: a.km + (b.km - a.km) * f, part: a.part + (b.part - a.part) * f, stands: b.km === a.km };
  }

  private show() {
    const way = this.choice === "turn" ? "turn" : "stay";
    const d = this.drives[way];
    this.minutes = Math.min(this.minutes, d.minutes);
    const at = this.where(d, this.minutes);
    this.hint.mesh.visible = this.choice === "ask";
    this.hint.only(...this.parts);
    this.drives.turn.band.mesh.visible = this.choice === "turn";
    for (const k of ["turn", "stay"] as const) {
      this.trail[k].mesh.visible = k === way;
      this.trail[k].only(0, at.part);
    }
    // The trailer hangs on the cab and follows a little later round the bends.
    const { band } = d;
    const long = band.spots.length / 14; // units
    const [head, hook, tail] = [band.at(at.part), band.at(at.part - (0.35 * SIZE) / long), band.at(at.part - (1.5 * SIZE) / long)];
    const front = band.at(at.part + (0.3 * SIZE) / long);
    if (front.distanceTo(hook) < 0.05) front.copy(head).add(head.clone().sub(hook));
    const face = (from: THREE.Vector3, to: THREE.Vector3) => Math.atan2(-(to.z - from.z), to.x - from.x);
    this.cab.position.copy(head).setY(0.045);
    this.cab.rotation.y = face(hook, front);
    this.trailer.position.copy(hook).setY(0.045);
    this.trailer.rotation.y = face(tail, hook);
    const done = this.choice !== "ask" && this.minutes >= d.minutes;
    const full = done ? d.minutes : Math.floor(this.minutes);
    if (full !== this.told) {
      this.told = full;
      this.tell({ minutes: full, km: at.km, stands: at.stands, done });
    }
  }

  protected step(_: number, dt: number) {
    if (this.choice !== "ask" && !this.still) this.minutes += dt * 26; // 26 minutes in a second
    this.show();
    const soft = 1 - Math.exp(-dt * 2.4);
    this.lean.x += (this.lean.tx - this.lean.x) * soft;
    this.lean.y += (this.lean.ty - this.lean.y) * soft;
    this.rise = this.still ? 0 : this.rise * Math.exp(-dt * 1.7);
    this.frameIt();
    const { clientWidth: w, clientHeight: h } = this.box;
    const p = new THREE.Vector3();
    for (const { el, at } of this.labels) {
      p.copy(at).project(this.camera);
      el.style.transform = `translate(${(((p.x + 1) / 2) * w).toFixed(1)}px, ${(((1 - p.y) / 2) * h).toFixed(1)}px)`;
    }
  }

  /** Moves the camera until the whole drive stands in its part of the box. */
  private frameIt() {
    const cam = this.camera;
    const room = this.room(this.box.clientWidth, this.box.clientHeight);
    const yaw = 0.16 - this.lean.x * 0.12;
    const lift = 0.86 + this.lean.y * 0.06 + this.rise * 0.45;
    const dir = new THREE.Vector3(Math.sin(yaw) * Math.cos(lift), Math.sin(lift), Math.cos(yaw) * Math.cos(lift));
    const [goalX, goalY] = [room.left + room.right - 1, 1 - room.top - room.bottom];
    const [halfX, halfY] = [room.right - room.left, room.bottom - room.top];
    const mid = new THREE.Vector3(0, 0, -2);
    const [right, up, probe] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
    let far = 34;
    for (let i = 0; i < 8; i++) {
      cam.position.copy(mid).addScaledVector(dir, far);
      cam.lookAt(mid);
      cam.updateMatrixWorld();
      let [l, r, b, t] = [9, -9, 9, -9];
      for (const c of this.frameOf) {
        probe.copy(c).project(cam);
        l = Math.min(l, probe.x);
        r = Math.max(r, probe.x);
        b = Math.min(b, probe.y);
        t = Math.max(t, probe.y);
      }
      const high = Math.tan(THREE.MathUtils.degToRad(cam.fov / 2)) * far;
      right.setFromMatrixColumn(cam.matrixWorld, 0);
      up.setFromMatrixColumn(cam.matrixWorld, 1);
      mid.addScaledVector(right, ((l + r) / 2 - goalX) * high * cam.aspect).addScaledVector(up, ((b + t) / 2 - goalY) * high);
      far *= Math.max((r - l) / 2 / halfX, (t - b) / 2 / halfY);
    }
  }

  override close() {
    this.off.abort();
    for (const { el } of this.labels) el.remove();
    this.scene.traverse((o) => {
      if (!(o instanceof THREE.Mesh)) return;
      o.geometry.dispose();
      for (const m of [o.material].flat() as THREE.Material[]) m.dispose();
    });
    super.close();
  }
}
