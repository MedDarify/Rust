import * as THREE from "three";
import { Stage } from "./stage";

/* The letters as they are cut: corners only, in a field of 1 × 1.4. */
const K = [[0, 0], [0.3, 0], [0.3, 0.46], [0.42, 0.58], [0.7, 0], [1.05, 0], [0.64, 0.8], [1.02, 1.4], [0.68, 1.4], [0.3, 0.8], [0.3, 1.4], [0, 1.4]];
const E = [[0, 0], [0.9, 0], [0.9, 0.28], [0.3, 0.28], [0.3, 0.57], [0.8, 0.57], [0.8, 0.84], [0.3, 0.84], [0.3, 1.12], [0.9, 1.12], [0.9, 1.4], [0, 1.4]];
const R = [[0, 0], [0.3, 0], [0.3, 0.47], [0.46, 0.47], [0.7, 0], [1.05, 0], [0.76, 0.54], [0.95, 0.72], [0.95, 1.18], [0.72, 1.4], [0, 1.4]];
const F = [[0, 0], [0.3, 0], [0.3, 0.53], [0.8, 0.53], [0.8, 0.81], [0.3, 0.81], [0.3, 1.12], [0.9, 1.12], [0.9, 1.4], [0, 1.4]];
const LETTERS: [number[][], number][] = [[K, -2.36], [E, -1.12], [R, -0.02], [F, 1.22]];
const PLATE = 0.16;

/**
 * The opening picture: a laser cuts the name out of a steel plate. The gap it leaves is called the
 * kerf. When the cut is done the letters lift out, further the more you scroll.
 */
export class Cut extends Stage {
  private readonly path: THREE.CurvePath<THREE.Vector3>[] = [];
  private readonly length: number;
  private readonly glow: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>[] = [];
  private readonly letters: THREE.Group[] = [];
  private readonly head = new THREE.Group();
  private readonly beam: THREE.PointLight;
  private readonly sparks: THREE.Points<THREE.BufferGeometry, THREE.PointsMaterial>;
  private readonly fly: { at: THREE.Vector3; way: THREE.Vector3; age: number }[] = [];
  private readonly rig = new THREE.Group();
  private readonly look = new THREE.Vector2();
  private readonly plate = new THREE.MeshStandardMaterial({ color: "#8b8f88", roughness: 0.5, metalness: 0.92 });
  private readonly steel = new THREE.MeshStandardMaterial({ color: "#d4d8d0", roughness: 0.24, metalness: 0.9 });
  private readonly dark = new THREE.MeshStandardMaterial({ color: "#23231f", roughness: 0.5, metalness: 0.3 });
  private readonly lime = new THREE.MeshStandardMaterial({ color: "#c9f235", roughness: 0.4, emissive: "#c9f235", emissiveIntensity: 0.25 });
  /** 0 at the top of the page, 1 when the hero has scrolled away. */
  scroll = 0;
  private cut = 0;
  private lift = 0;

  constructor(box: HTMLElement) {
    super(box);
    this.renderer.toneMappingExposure = 0.95;
    this.scene.environmentIntensity = 0.55;
    this.sun([-5, 6, 5], 6, 1.5);
    this.plate.map = this.brushed();
    this.scene.add(this.rig);

    const sheet = new THREE.Shape([[-3.1, -1.25], [3.1, -1.25], [3.1, 1.25], [-3.1, 1.25]].map(([x, y]) => new THREE.Vector2(x, y)));
    const bevel = { depth: PLATE, bevelEnabled: true, bevelThickness: 0.012, bevelSize: 0.012, bevelSegments: 2 };
    for (const [corners, x] of LETTERS) {
      const points = corners.map(([px, py]) => new THREE.Vector2(x + px, py - 0.7));
      sheet.holes.push(new THREE.Path([...points, points[0]]));
      // A little smaller than its hole: that gap is the kerf.
      const middle = points.reduce((s, p) => s.add(p), new THREE.Vector2()).divideScalar(points.length);
      const letter = new THREE.Mesh(new THREE.ExtrudeGeometry(new THREE.Shape(points), { ...bevel, bevelSize: -0.022 }), this.plate);
      letter.position.set(-middle.x, -middle.y, 0);
      letter.castShadow = letter.receiveShadow = true;
      const g = new THREE.Group();
      g.add(letter);
      g.position.set(middle.x, middle.y, 0);
      this.letters.push(g);
      const line = new THREE.CurvePath<THREE.Vector3>();
      points.forEach((p, i) => {
        const n = points[(i + 1) % points.length];
        line.add(new THREE.LineCurve3(new THREE.Vector3(p.x, p.y, PLATE + 0.016), new THREE.Vector3(n.x, n.y, PLATE + 0.016)));
      });
      this.path.push(line);
      const seam = new THREE.Mesh(this.ribbon(line), new THREE.MeshBasicMaterial({ color: "#d9ff4d", toneMapped: false, transparent: true, side: THREE.DoubleSide }));
      this.glow.push(seam);
      this.rig.add(g, seam);
    }
    this.length = this.path.reduce((n, p) => n + p.getLength(), 0);
    const plate = new THREE.Mesh(new THREE.ExtrudeGeometry(sheet, bevel), this.plate);
    plate.castShadow = plate.receiveShadow = true;
    this.rig.add(plate);
    for (const x of [-2.9, 2.9]) for (const y of [-1.05, 1.05]) {
      const bolt = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.05, 6), this.dark);
      bolt.rotation.x = Math.PI / 2;
      bolt.position.set(x, y, PLATE + 0.03);
      this.rig.add(bolt);
    }

    const part = (geometry: THREE.BufferGeometry, material: THREE.Material, z: number) => {
      const mesh = new THREE.Mesh(geometry, material);
      mesh.rotation.x = Math.PI / 2;
      mesh.position.z = z;
      mesh.castShadow = true;
      this.head.add(mesh);
    };
    part(new THREE.CylinderGeometry(0.05, 0.012, 0.16, 24), new THREE.MeshStandardMaterial({ color: "#d9b04a", roughness: 0.3, metalness: 0.85 }), 0.13);
    part(new THREE.CylinderGeometry(0.12, 0.09, 0.2, 28), this.dark, 0.31);
    part(new THREE.CylinderGeometry(0.14, 0.14, 0.07, 28), this.lime, 0.44);
    part(new THREE.CylinderGeometry(0.12, 0.12, 0.5, 28), this.steel, 0.72);
    this.beam = new THREE.PointLight("#dcff6b", 7, 3.2, 1.7);
    this.beam.position.z = 0.09;
    this.head.add(this.beam, new THREE.Mesh(new THREE.SphereGeometry(0.022, 12, 8), new THREE.MeshBasicMaterial({ color: "#fbffe6", toneMapped: false })));
    this.rig.add(this.head);

    for (let i = 0; i < 90; i++) this.fly.push({ at: new THREE.Vector3(0, 0, -99), way: new THREE.Vector3(), age: 1 });
    const cloud = new THREE.BufferGeometry();
    cloud.setAttribute("position", new THREE.BufferAttribute(new Float32Array(this.fly.length * 3), 3));
    this.sparks = new THREE.Points(cloud, new THREE.PointsMaterial({ color: "#eaff9a", size: 0.028, toneMapped: false, transparent: true }));
    this.sparks.frustumCulled = false;
    this.rig.add(this.sparks);

    if (this.still) this.cut = 1;
    addEventListener("pointermove", this.move, { passive: true });
  }
  private readonly move = (e: PointerEvent) => this.look.set((e.clientX / innerWidth) * 2 - 1, (e.clientY / innerHeight) * 2 - 1);

  /** Fine lines in one direction, as a grinder leaves them. */
  private brushed() {
    const canvas = Object.assign(document.createElement("canvas"), { width: 512, height: 512 });
    const pen = canvas.getContext("2d");
    if (pen) {
      pen.fillStyle = "#e4e4e0";
      pen.fillRect(0, 0, 512, 512);
      for (let i = 0; i < 2600; i++) {
        pen.fillStyle = `rgb(${Math.random() > 0.5 ? "255 255 255" : "60 60 55"} / ${Math.random() * 0.13})`;
        pen.fillRect(Math.random() * 512 - 200, Math.random() * 512, 120 + Math.random() * 500, 0.6 + Math.random());
      }
    }
    const map = new THREE.CanvasTexture(canvas);
    map.colorSpace = THREE.SRGBColorSpace;
    map.wrapS = map.wrapT = THREE.RepeatWrapping;
    map.repeat.set(0.4, 0.4);
    map.anisotropy = 8;
    return map;
  }

  /** A flat band along the line, drawn bit by bit. */
  private ribbon(line: THREE.CurvePath<THREE.Vector3>) {
    const at: number[] = [];
    const index: number[] = [];
    const w = 0.017;
    for (const c of line.curves as THREE.LineCurve3[]) {
      const way = c.v2.clone().sub(c.v1).normalize();
      const side = new THREE.Vector3(-way.y, way.x, 0).multiplyScalar(w);
      const steps = Math.max(2, Math.round(c.getLength() * 30));
      for (let i = 0; i < steps; i++) {
        const a = c.getPoint(i / steps).addScaledVector(way, -w);
        const b = c.getPoint((i + 1) / steps).addScaledVector(way, w);
        const n = at.length / 3;
        for (const p of [a.clone().add(side), a.clone().sub(side), b.clone().add(side), b.clone().sub(side)]) at.push(p.x, p.y, p.z);
        index.push(n, n + 1, n + 2, n + 1, n + 3, n + 2);
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(at, 3));
    g.setIndex(index);
    return g;
  }

  protected resized(aspect: number) {
    this.camera.fov = 30;
    this.camera.position.set(0, 0, 8.6 * Math.max(1, 1.75 / aspect));
    this.camera.lookAt(0, 0, 0);
  }

  protected step(t: number, dt: number) {
    if (!this.still) this.cut = Math.min(1, this.cut + dt / 6.5);
    const eased = this.cut;
    let left = eased * this.length;
    let tool: THREE.Vector3 | undefined;
    this.path.forEach((line, i) => {
      const own = line.getLength();
      const part = THREE.MathUtils.clamp(left / own, 0, 1);
      const seam = this.glow[i];
      const all = seam.geometry.index?.count ?? 0;
      seam.geometry.setDrawRange(0, Math.floor((all * part) / 6) * 6);
      if (part > 0 && part < 1) tool = line.getPointAt(part);
      left -= own;
    });
    const done = eased >= 1;
    this.lift = THREE.MathUtils.lerp(this.lift, done ? 1 : 0, this.still ? 1 : 1 - Math.exp(-dt * 1.8));
    const out = this.lift * 0.32 + this.scroll * 2.4;
    this.letters.forEach((g, i) => {
      const wave = this.still ? 0 : Math.sin(t * 0.9 + i * 0.9) * 0.035 * this.lift;
      g.position.z = out * (1 + i * 0.16) + wave;
      g.rotation.set(this.scroll * (0.5 - i * 0.12), this.scroll * (i - 1.5) * 0.5, this.scroll * (i - 1.5) * -0.12);
    });
    for (const s of this.glow) s.material.opacity = done ? 0.55 + 0.45 * (1 - this.lift) : 1;

    this.head.visible = !done || this.lift < 0.98;
    if (tool) this.head.position.copy(tool);
    else if (done) this.head.position.z += dt * 2.6;
    this.beam.intensity = tool ? 6 + Math.sin(t * 60) * 1.5 : 0;
    this.shower(dt, tool);

    const ease = this.still ? 1 : 1 - Math.exp(-dt * 3);
    this.rig.rotation.x = THREE.MathUtils.lerp(this.rig.rotation.x, -0.56 + this.look.y * 0.05 - this.scroll * 0.35, ease);
    this.rig.rotation.y = THREE.MathUtils.lerp(this.rig.rotation.y, -0.3 + this.look.x * 0.09, ease);
    this.rig.rotation.z = THREE.MathUtils.lerp(this.rig.rotation.z, 0.06, ease);
  }

  private shower(dt: number, tool?: THREE.Vector3) {
    const at = this.sparks.geometry.getAttribute("position") as THREE.BufferAttribute;
    let fresh = tool ? 3 : 0;
    this.fly.forEach((s, i) => {
      if (s.age >= 1 && fresh > 0 && tool) {
        fresh--;
        const a = Math.random() * Math.PI * 2;
        s.at.copy(tool);
        s.way.set(Math.cos(a) * (0.4 + Math.random()), Math.sin(a) * (0.4 + Math.random()), 0.8 + Math.random() * 1.6);
        s.age = 0;
      }
      s.age += dt * 1.9;
      s.way.z -= dt * 5;
      s.at.addScaledVector(s.way, dt);
      if (s.age >= 1) s.at.z = -99;
      at.setXYZ(i, s.at.x, s.at.y, s.at.z);
    });
    at.needsUpdate = true;
  }
  close() {
    removeEventListener("pointermove", this.move);
    this.plate.map?.dispose();
    for (const m of [this.plate, this.steel, this.dark, this.lime, this.sparks.material, ...this.glow.map((g) => g.material)]) m.dispose();
    super.close();
  }
}
