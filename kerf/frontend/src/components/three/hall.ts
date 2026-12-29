import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { MACHINES } from "@/lib/names";
import type { WorkCenter } from "@/lib/types";
import { build, dispose, type Model } from "./machines";
import { Stage } from "./stage";

type Place = { model: Model; pad: THREE.Mesh<THREE.ShapeGeometry, THREE.MeshBasicMaterial>; state: string; t: number };

/** A flat rounded frame that lies around a machine. */
function frameShape(w: number, d: number, line: number) {
  const round = (path: THREE.Path, hw: number, hd: number, r: number) => {
    path.moveTo(-hw + r, -hd);
    path.lineTo(hw - r, -hd).quadraticCurveTo(hw, -hd, hw, -hd + r);
    path.lineTo(hw, hd - r).quadraticCurveTo(hw, hd, hw - r, hd);
    path.lineTo(-hw + r, hd).quadraticCurveTo(-hw, hd, -hw, hd - r);
    path.lineTo(-hw, -hd + r).quadraticCurveTo(-hw, -hd, -hw + r, -hd);
  };
  const shape = new THREE.Shape();
  round(shape, w / 2, d / 2, 0.35);
  const hole = new THREE.Path();
  round(hole, w / 2 - line, d / 2 - line, 0.28);
  shape.holes.push(hole);
  return shape;
}

/**
 * The shop floor in 3D. Every machine stands where it stands in the shop, moves while it works
 * and wears the color of its state. Labels are real buttons in the page: this class only puts
 * them in the right place.
 */
export class Hall extends Stage {
  private readonly places = new Map<string, Place>();
  private readonly controls: OrbitControls;
  private readonly floor: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshStandardMaterial>;
  private readonly lanes: THREE.MeshBasicMaterial;
  private readonly pointer = new THREE.Vector2();
  private picked = "";
  private readonly goal = new THREE.Vector3(0, 0, 0.5);
  private far = 27;

  constructor(
    box: HTMLElement,
    private readonly label: (id: string) => HTMLElement | null,
    private readonly pick: (id: string) => void,
  ) {
    super(box);
    this.sun([-9, 16, 9], 17, 2.3);
    this.floor = new THREE.Mesh(new THREE.PlaneGeometry(200, 200), new THREE.MeshStandardMaterial({ roughness: 0.95 }));
    this.floor.rotation.x = -Math.PI / 2;
    this.floor.receiveShadow = true;
    this.scene.add(this.floor);
    this.lanes = new THREE.MeshBasicMaterial({ transparent: true, toneMapped: false });
    for (const z of [-2.55, 3.45]) {
      for (const side of [-0.62, 0.62]) {
        const lane = new THREE.Mesh(new THREE.PlaneGeometry(26, 0.06), this.lanes);
        lane.rotation.x = -Math.PI / 2;
        lane.position.set(0, 0.006, z + side);
        this.scene.add(lane);
      }
    }
    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    Object.assign(this.controls, { enableZoom: false, enablePan: false, enableDamping: true, minPolarAngle: 0.45, maxPolarAngle: 1.25, minAzimuthAngle: -0.9, maxAzimuthAngle: 0.9 });
    this.controls.addEventListener("change", this.redraw);
    // A finger on a phone scrolls the page. A tap still opens a machine.
    if (matchMedia("(pointer: coarse)").matches) {
      this.controls.enabled = false;
      this.renderer.domElement.style.touchAction = "pan-y";
    }
    this.camera.position.set(8.5, 17, 25);
    this.controls.target.copy(this.goal);
    this.renderer.domElement.addEventListener("click", this.click);
    this.renderer.domElement.addEventListener("pointermove", this.hover);
  }

  private readonly redraw = () => this.wake();
  private find(e: MouseEvent) {
    const r = this.renderer.domElement.getBoundingClientRect();
    this.pointer.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    const ray = new THREE.Raycaster();
    ray.setFromCamera(this.pointer, this.camera);
    let best: { id: string; far: number } | undefined;
    for (const [id, { model }] of this.places) {
      const hit = ray.intersectObject(model.group, true)[0];
      if (hit && (!best || hit.distance < best.far)) best = { id, far: hit.distance };
    }
    return best?.id;
  }
  private readonly click = (e: MouseEvent) => this.pick(this.find(e) ?? "");
  private readonly hover = (e: PointerEvent) => {
    if (e.buttons === 0 && e.pointerType === "mouse") this.renderer.domElement.style.cursor = this.find(e) ? "pointer" : "grab";
  };

  colors(dark: boolean) {
    this.floor.material.color.set(dark ? "#1d1d19" : "#dfe0d4");
    this.scene.fog = new THREE.Fog(dark ? "#1a1a16" : "#eeefe6", 30, 62);
    this.scene.background = new THREE.Color(dark ? "#1a1a16" : "#eeefe6");
    this.lanes.color.set(dark ? "#4b5a17" : "#b9cf6a");
    this.renderer.toneMappingExposure = dark ? 0.72 : 1.02;
    this.wake();
  }

  /** Puts new machines on the floor and gives the others their new state. */
  show(centers: WorkCenter[]) {
    for (const c of centers) {
      let place = this.places.get(c.id);
      if (!place) {
        const model = build(c.kind);
        model.group.position.set(c.x, 0, c.y);
        const pad = new THREE.Mesh(new THREE.ShapeGeometry(frameShape(4.15, 3.3, 0.11)), new THREE.MeshBasicMaterial({ toneMapped: false, transparent: true }));
        pad.rotation.x = -Math.PI / 2;
        pad.position.set(c.x, 0.012, c.y);
        this.scene.add(model.group, pad);
        // Not all machines make the same move at the same time.
        place = { model, pad, state: "", t: (c.x + 20) * 1.7 };
        model.tick(place.t);
        this.places.set(c.id, place);
      }
      if (place.state === c.state) continue;
      place.state = c.state;
      const color = MACHINES[c.state]?.color ?? "#a9a99c";
      place.pad.material.color.set(color);
      place.model.lamp.color.set(color);
      place.model.lamp.emissive.set(color);
      for (const g of place.model.glow) g.visible = c.state === "RUNNING";
    }
    this.wake();
  }
  select(id: string) {
    this.picked = id;
    const place = this.places.get(id);
    this.goal.set(place ? place.model.group.position.x * 0.55 : 0, 0, place ? place.model.group.position.z * 0.55 : 0.5);
    this.wake();
  }

  protected resized(aspect: number) {
    this.far = 27 * Math.max(1, 1.75 / aspect);
  }
  protected step(t: number, dt: number) {
    const near = this.picked ? 0.72 : 1;
    const ease = this.still ? 1 : 1 - Math.exp(-dt * 4);
    this.controls.target.lerp(this.goal, ease);
    const arm = this.camera.position.clone().sub(this.controls.target);
    arm.setLength(THREE.MathUtils.lerp(arm.length(), this.far * near, ease));
    this.camera.position.copy(this.controls.target).add(arm);
    this.controls.update();
    const v = new THREE.Vector3();
    const { clientWidth: w, clientHeight: h } = this.box;
    for (const [id, place] of this.places) {
      if (place.state === "RUNNING" && !this.still) place.model.tick((place.t += dt));
      place.pad.material.opacity = place.state === "DOWN" && !this.still ? 0.55 + 0.45 * Math.sin(t * 4) : id === this.picked ? 1 : 0.85;
      const el = this.label(id);
      if (!el) continue;
      v.copy(place.model.group.position).setY(3).project(this.camera);
      el.style.transform = `translate(-50%, -100%) translate(${((v.x + 1) / 2) * w}px, ${((1 - v.y) / 2) * h}px)`;
      el.style.opacity = Math.abs(v.x) > 1.02 || Math.abs(v.y) > 1.02 ? "0" : "1";
    }
  }
  close() {
    this.controls.dispose();
    this.renderer.domElement.removeEventListener("click", this.click);
    this.renderer.domElement.removeEventListener("pointermove", this.hover);
    for (const { model, pad } of this.places.values()) {
      dispose(model);
      pad.material.dispose();
    }
    this.floor.material.dispose();
    this.lanes.dispose();
    super.close();
  }
}
