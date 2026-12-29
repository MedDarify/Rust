import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { Stage } from "./stage";

const W = 2.3;
const H = 2.9;
const GAP = 1.05;
const INK = "#0d1512";
const GREEN = "#0b5d41";
type Paper = { name: string; big: string; lines: string[]; mark?: "sign" | "check" };
const PAPERS: Paper[] = [
  { name: "Booked", big: "9:40", lines: ["Tuesday, follow-up", "Maya Ortiz"] },
  { name: "Seen", big: "Room 2", lines: ["Waited 12 minutes", "Dr. Rivas"] },
  { name: "Signed", big: "Note", lines: ["Same dose, back in", "three months"], mark: "sign" },
  { name: "Sent", big: "$119", lines: ["Claim CL-80854", "To the payer"] },
  { name: "Paid", big: "$119", lines: ["Twelve days later", "Matches the bank"], mark: "check" },
];

function print(p: Paper, serif: string, sans: string) {
  const c = document.createElement("canvas");
  c.width = 460;
  c.height = 580;
  const g = c.getContext("2d")!;
  g.fillStyle = "#ffffff";
  g.fillRect(0, 0, 460, 580);
  g.fillStyle = GREEN;
  g.font = `600 30px ${sans}`;
  g.fillText(p.name, 62, 92);
  g.fillStyle = INK;
  g.font = `500 98px ${serif}`;
  g.fillText(p.big, 56, 290);
  g.fillStyle = "#55615b";
  g.font = `400 27px ${sans}`;
  p.lines.forEach((l, i) => g.fillText(l, 62, 350 + i * 38));
  g.strokeStyle = GREEN;
  g.lineCap = g.lineJoin = "round";
  g.lineWidth = 6;
  g.beginPath();
  if (p.mark === "sign") {
    g.moveTo(66, 500);
    g.bezierCurveTo(110, 430, 120, 540, 150, 490);
    g.bezierCurveTo(170, 450, 180, 530, 210, 492);
    g.bezierCurveTo(230, 468, 250, 520, 290, 484);
  } else if (p.mark === "check") {
    g.lineWidth = 12;
    g.moveTo(70, 488);
    g.lineTo(98, 516);
    g.lineTo(152, 452);
  } else {
    g.strokeStyle = "#dde4df";
    g.lineWidth = 8;
    g.moveTo(66, 478);
    g.lineTo(330, 478);
    g.moveTo(66, 512);
    g.lineTo(240, 512);
  }
  g.stroke();
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

/** Five papers of one visit, sewn together. A needle pulls the thread through while the page opens. */
export class ThreadStage extends Stage {
  private readonly row = new THREE.Group();
  private readonly papers: THREE.Group[] = [];
  private readonly needle = new THREE.Group();
  private readonly curve: THREE.CatmullRomCurve3;
  private readonly tube: THREE.Mesh<THREE.TubeGeometry, THREE.MeshPhysicalMaterial>;
  private readonly all: number;
  private readonly aim = { x: 0, y: 0 };
  private readonly lean = { x: 0, y: 0 };
  /** How far the thread is through, from 0 to 1. */
  sewn = 0;

  constructor(box: HTMLElement) {
    super(box);
    const css = getComputedStyle(document.documentElement);
    const serif = css.getPropertyValue("--font-source") || "serif";
    const sans = css.getPropertyValue("--font-hanken") || "sans-serif";
    this.renderer.toneMapping = THREE.NoToneMapping;
    this.scene.environmentIntensity = 0.62;
    this.sun([-3, 8, 9], 10, 1.5);
    this.scene.add(this.row);
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(80, 40), new THREE.ShadowMaterial({ opacity: 0.13 }));
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = -H / 2 - 0.02;
    floor.receiveShadow = true;
    this.scene.add(floor);
    const edge = new THREE.MeshStandardMaterial({ color: "#ffffff", roughness: 0.85 });
    const path: THREE.Vector3[] = [];
    const all = PAPERS.length * W + (PAPERS.length - 1) * GAP;
    path.push(new THREE.Vector3(-all / 2 - 9, 1.6, 1.4), new THREE.Vector3(-all / 2 - 2.2, 0.2, 1.1));
    PAPERS.forEach((p, i) => {
      const g = new THREE.Group();
      const x = -all / 2 + W / 2 + i * (W + GAP);
      const y = [0, 0.1, -0.03, 0.12, 0][i];
      g.position.set(x, Math.max(0, y), -Math.abs(i - 2) * -0.16);
      g.rotation.y = (2 - i) * 0.055;
      const body = new THREE.Mesh(new RoundedBoxGeometry(W, H, 0.06, 4, 0.03), edge);
      body.castShadow = body.receiveShadow = true;
      const face = new THREE.Mesh(new THREE.PlaneGeometry(W - 0.07, H - 0.07), new THREE.MeshStandardMaterial({ map: print(p, serif, sans), roughness: 0.85 }));
      face.position.z = 0.0315;
      face.receiveShadow = true;
      g.add(body, face);
      for (const side of [-1, 1]) {
        const hole = new THREE.Mesh(new THREE.TorusGeometry(0.062, 0.02, 10, 24), new THREE.MeshStandardMaterial({ color: "#c3cdc7", metalness: 0.7, roughness: 0.3 }));
        const dark = new THREE.Mesh(new THREE.CircleGeometry(0.06, 20), new THREE.MeshBasicMaterial({ color: "#26322d" }));
        hole.position.set(side * (W / 2 - 0.2), 0.62, 0.036);
        dark.position.set(side * (W / 2 - 0.2), 0.62, 0.034);
        g.add(hole, dark);
      }
      this.row.add(g);
      this.papers.push(g);
      g.updateMatrixWorld(true);
      const at = (lx: number, z: number, dy = 0) => path.push(g.localToWorld(new THREE.Vector3(lx, 0.62 + dy, z)));
      // In through the left hole, along the back, out through the right one, and with some slack to the next paper.
      at(-W / 2 + 0.16, 0.24, 0.02);
      at(-W / 2 + 0.2, -0.02);
      at(-W / 2 + 0.5, -0.16);
      at(W / 2 - 0.5, -0.16);
      at(W / 2 - 0.2, -0.02);
      at(W / 2 - 0.12, 0.26, -0.03);
      if (i < PAPERS.length - 1) path.push(new THREE.Vector3(x + W / 2 + GAP / 2, 0.24 + (i % 2) * 0.1, 0.5));
    });
    path.push(new THREE.Vector3(all / 2 + 0.75, 0.15, 0.85), new THREE.Vector3(all / 2 + 1.55, 0.5, 0.7), new THREE.Vector3(all / 2 + 2.3, 1.25, 0.5));
    this.curve = new THREE.CatmullRomCurve3(path, false, "centripetal");
    const steps = 900;
    const around = 10;
    this.tube = new THREE.Mesh(new THREE.TubeGeometry(this.curve, steps, 0.036, around), new THREE.MeshPhysicalMaterial({ color: GREEN, roughness: 0.42, clearcoat: 0.5, sheen: 0.4 }));
    this.tube.castShadow = true;
    this.all = steps * around * 6;
    this.row.add(this.tube);
    const steel = new THREE.MeshStandardMaterial({ color: "#dfe6e2", metalness: 1, roughness: 0.16 });
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.004, 0.036, 1.25, 16), steel);
    shaft.rotation.x = Math.PI / 2;
    shaft.position.z = 0.72;
    const eye = new THREE.Mesh(new THREE.TorusGeometry(0.055, 0.02, 10, 24), steel);
    eye.scale.set(1, 1, 1.9);
    eye.rotation.y = Math.PI / 2;
    this.needle.add(shaft, eye);
    this.needle.traverse((o) => { o.castShadow = true; });
    this.row.add(this.needle);
    if (this.still) this.sewn = 1;
    window.addEventListener("pointermove", this.follow, { passive: true });
  }
  private readonly follow = (e: PointerEvent) => {
    if (e.pointerType !== "mouse" || this.still) return;
    this.aim.x = e.clientX / window.innerWidth - 0.5;
    this.aim.y = e.clientY / window.innerHeight - 0.5;
  };

  protected override resized(aspect: number) {
    this.camera.fov = 24;
    const half = Math.tan((this.camera.fov * Math.PI) / 360);
    // On a phone the row is too long, so only its end is shown: the needle, and the paper that says it is paid.
    const narrow = aspect < 1.5;
    const wide = narrow ? 8.6 : 22.5;
    this.camera.userData = { far: Math.max(wide / 2 / (half * aspect), 2.25 / half), x: narrow ? 7.6 : 1.7 };
  }
  protected step(t: number, dt: number) {
    const goal = Math.min(1, Math.max(0, t - 0.25) / 2.6);
    this.sewn = this.still ? 1 : 1 - (1 - goal) ** 3;
    this.tube.geometry.setDrawRange(0, Math.floor((this.all * this.sewn) / 60) * 60);
    this.curve.getPointAt(Math.min(1, this.sewn), this.needle.position);
    const ahead = this.curve.getTangentAt(Math.min(0.999, Math.max(0.001, this.sewn)));
    this.needle.lookAt(this.row.localToWorld(this.needle.position.clone()).add(ahead));
    const pull = 1 - Math.exp(-dt * 3);
    this.lean.x += (this.aim.x - this.lean.x) * pull;
    this.lean.y += (this.aim.y - this.lean.y) * pull;
    const { far = 24, x = 0 } = this.camera.userData as { far?: number; x?: number };
    this.camera.position.set(x + this.lean.x * 3, 0.55 - this.lean.y * 1.2, far);
    this.camera.lookAt(x, 0.05, 0);
  }
  override close() {
    window.removeEventListener("pointermove", this.follow);
    this.scene.traverse((o) => { if (o instanceof THREE.Mesh) (o.material as THREE.MeshStandardMaterial).map?.dispose(); });
    super.close();
  }
}
