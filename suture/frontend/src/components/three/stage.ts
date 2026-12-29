import * as THREE from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";

/** The part both 3D scenes share: a renderer that fits its box, draws only while it is seen, and cleans up after itself. */
export abstract class Stage {
  readonly renderer: THREE.WebGLRenderer;
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(30, 1, 0.1, 200);
  /** Asks for a still scene: it is drawn when something changed, not all the time. */
  protected still = matchMedia("(prefers-reduced-motion: reduce)").matches;
  private readonly clock = { last: 0, t: 0 };
  private readonly size: ResizeObserver;
  private readonly sight: IntersectionObserver;
  private seen = false;
  private frame = 0;

  constructor(protected readonly box: HTMLElement) {
    this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: "high-performance" });
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, 1.75));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.domElement.setAttribute("aria-hidden", "true");
    Object.assign(this.renderer.domElement.style, { position: "absolute", inset: "0", display: "block" });
    box.prepend(this.renderer.domElement);
    const maker = new THREE.PMREMGenerator(this.renderer);
    const room = new RoomEnvironment();
    this.scene.environment = maker.fromScene(room, 0.04).texture;
    this.scene.environmentIntensity = 0.55;
    room.dispose();
    maker.dispose();
    this.size = new ResizeObserver(() => this.fit());
    this.size.observe(box);
    this.sight = new IntersectionObserver(([e]) => {
      this.seen = e.isIntersecting;
      this.wake();
    });
    this.sight.observe(box);
  }

  protected sun(at: [number, number, number], reach: number, power: number) {
    const sun = new THREE.DirectionalLight("#fff8e8", power);
    sun.position.set(...at);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    Object.assign(sun.shadow.camera, { left: -reach, right: reach, top: reach, bottom: -reach, near: 1, far: 60 });
    sun.shadow.radius = 5;
    sun.shadow.normalBias = 0.03;
    this.scene.add(sun);
    return sun;
  }

  private fit() {
    const { clientWidth: w, clientHeight: h } = this.box;
    if (!w || !h) return;
    this.renderer.setSize(w, h);
    this.camera.aspect = w / h;
    this.resized(w / h);
    this.camera.updateProjectionMatrix();
    this.wake();
  }
  protected resized(aspect: number): void {
    void aspect;
  }
  protected abstract step(t: number, dt: number): void;

  /** Draws the next picture, and goes on by itself when things move. */
  wake() {
    if (this.frame || !this.seen) return;
    this.frame = requestAnimationFrame((now) => {
      this.frame = 0;
      const dt = Math.min(0.05, (now - this.clock.last) / 1000);
      this.clock.last = now;
      if (!this.still) this.clock.t += dt;
      this.step(this.clock.t, dt);
      this.renderer.render(this.scene, this.camera);
      if (!this.still) this.wake();
    });
  }

  close() {
    cancelAnimationFrame(this.frame);
    this.seen = false;
    this.size.disconnect();
    this.sight.disconnect();
    this.scene.environment?.dispose();
    this.scene.traverse((o) => {
      if (o instanceof THREE.Mesh || o instanceof THREE.Points || o instanceof THREE.Line) (o.geometry as THREE.BufferGeometry).dispose();
    });
    this.renderer.dispose();
    this.renderer.domElement.remove();
  }
}
