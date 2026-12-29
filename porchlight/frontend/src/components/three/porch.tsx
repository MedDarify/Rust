"use client";

import { useReducedMotion } from "motion/react";
import { useEffect, useRef } from "react";
import * as THREE from "three";
import { cn } from "cn";

const PLANK = 0.44;
/** Builds the porch once: a wall of boards, a door, two pots and the lantern that hangs on its chain. */
function build(scene: THREE.Scene) {
  const mat = (color: string, more: THREE.MeshStandardMaterialParameters = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.82, ...more });
  const add = (geometry: THREE.BufferGeometry, material: THREE.Material, [x, y, z]: [number, number, number], parent: THREE.Object3D = scene) => {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.set(x, y, z);
    mesh.castShadow = mesh.receiveShadow = true;
    parent.add(mesh);
    return mesh;
  };
  const box = (w: number, h: number, d: number) => new THREE.BoxGeometry(w, h, d);
  const rows = (geometry: THREE.BufferGeometry, material: THREE.Material, n: number, put: (o: THREE.Object3D, i: number) => void) => {
    const mesh = new THREE.InstancedMesh(geometry, material, n);
    const o = new THREE.Object3D();
    for (let i = 0; i < n; i++) {
      put(o, i);
      o.updateMatrix();
      mesh.setMatrixAt(i, o.matrix);
      // No two boards have quite the same colour.
      mesh.setColorAt(i, new THREE.Color().setScalar(0.86 + ((i * 37) % 11) / 50));
    }
    mesh.castShadow = mesh.receiveShadow = true;
    scene.add(mesh);
  };
  rows(box(40, PLANK + 0.05, 0.08), mat("#3a6a6c"), 18, (o, i) => (o.position.set(0, -1.6 + PLANK / 2 + i * PLANK, 0), (o.rotation.x = -0.12)));
  rows(box(40, 0.1, 0.56), mat("#8d6b4a"), 9, (o, i) => o.position.set(0, -1.66, 0.3 + i * 0.6));

  const trim = mat("#efe9da");
  const door = new THREE.Group();
  door.position.set(2.75, -1.6, 0.06);
  scene.add(door);
  add(box(0.2, 3.7, 0.22), trim, [-0.95, 1.85, 0.05], door);
  add(box(0.2, 3.7, 0.22), trim, [0.95, 1.85, 0.05], door);
  add(box(2.4, 0.26, 0.3), trim, [0, 3.78, 0.08], door);
  const paint = mat("#b9502a", { roughness: 0.55 });
  add(box(1.72, 3.6, 0.1), paint, [0, 1.8, 0.02], door);
  for (const [x, y, h] of [[-0.4, 0.75, 0.95], [0.4, 0.75, 0.95], [-0.4, 1.95, 1.05], [0.4, 1.95, 1.05]]) add(box(0.58, h, 0.07), paint, [x, y, 0.09], door);
  const pane = mat("#33483f", { emissive: "#f4c95d", emissiveIntensity: 0, roughness: 0.3 });
  for (const x of [-0.4, 0.4]) add(box(0.58, 0.5, 0.05), pane, [x, 3.05, 0.09], door);
  add(new THREE.SphereGeometry(0.075, 20, 16), mat("#d8b45a", { metalness: 0.85, roughness: 0.3 }), [0.68, 1.62, 0.2], door);
  add(box(1.6, 0.05, 0.8), mat("#6e5a38"), [0, 0.02, 1.05], door);

  const leaf = mat("#3f8f63", { flatShading: true });
  for (const [x, z, s] of [[4.35, 0.75, 1], [1.05, 0.7, 0.78]]) {
    const pot = new THREE.Group();
    pot.position.set(x, -1.6, z);
    pot.scale.setScalar(s);
    scene.add(pot);
    add(new THREE.CylinderGeometry(0.4, 0.28, 0.62, 28), mat("#c98a5e"), [0, 0.31, 0], pot);
    for (const [a, b, c, r] of [[0, 1.05, 0, 0.5], [-0.28, 0.82, 0.12, 0.34], [0.3, 0.86, 0.06, 0.36], [0.04, 1.5, -0.04, 0.32]]) add(new THREE.IcosahedronGeometry(r, 1), leaf, [a, b, c], pot).rotation.set(a * 9, b * 5, c * 7);
  }

  const lantern = new THREE.Group();
  lantern.position.set(0.35, 4.3, 1.15);
  scene.add(lantern);
  const iron = mat("#161d1b", { metalness: 0.6, roughness: 0.45 });
  for (let i = 0; i < 9; i++) add(new THREE.TorusGeometry(0.07, 0.018, 8, 18), iron, [0, -0.1 - i * 0.115, 0], lantern).rotation.y = i % 2 ? Math.PI / 2 : 0;
  const body = new THREE.Group();
  body.position.y = -1.85;
  lantern.add(body);
  add(new THREE.ConeGeometry(0.56, 0.4, 4), iron, [0, 0.62, 0], body).rotation.y = Math.PI / 4;
  add(new THREE.CylinderGeometry(0.1, 0.16, 0.16, 16), iron, [0, 0.82, 0], body);
  add(box(0.72, 0.05, 0.72), iron, [0, 0.42, 0], body);
  add(box(0.64, 0.08, 0.64), iron, [0, -0.42, 0], body);
  for (const x of [-0.29, 0.29]) for (const z of [-0.29, 0.29]) add(box(0.045, 0.82, 0.045), iron, [x, 0, z], body);
  const glass = add(box(0.55, 0.78, 0.55), new THREE.MeshStandardMaterial({ color: "#fff2cf", emissive: "#f4c95d", emissiveIntensity: 0, transparent: true, opacity: 0.2, roughness: 0.1, depthWrite: false }), [0, 0, 0], body);
  const bulb = add(new THREE.SphereGeometry(0.13, 24, 18), new THREE.MeshStandardMaterial({ color: "#fff4d8", emissive: "#ffd98a", emissiveIntensity: 0 }), [0, -0.04, 0], body);
  glass.castShadow = bulb.castShadow = false;
  const light = new THREE.PointLight("#ffd59a", 0, 22, 1.55);
  light.castShadow = true;
  light.shadow.mapSize.set(1024, 1024);
  light.shadow.radius = 5;
  light.shadow.bias = -0.003;
  body.add(light);

  const moths = Array.from({ length: 5 }, (_, i) => {
    const m = add(new THREE.PlaneGeometry(0.07, 0.05), new THREE.MeshBasicMaterial({ color: "#ffedc2", side: THREE.DoubleSide, transparent: true, opacity: 0 }), [0, 0, 0]);
    m.castShadow = m.receiveShadow = false;
    m.userData.at = i * 1.7;
    return m;
  });
  scene.add(new THREE.HemisphereLight("#8fb2c8", "#1b2a26", 1.1));
  const moon = new THREE.DirectionalLight("#9fc3e6", 1.35);
  moon.position.set(-7, 9, 8);
  scene.add(moon);
  return { lantern, glass: glass.material as THREE.MeshStandardMaterial, bulb: bulb.material as THREE.MeshStandardMaterial, pane, light, moths };
}

/** A porch at night. The light goes on and off with `on`; pressing the picture asks for the other one. */
export function Porch({ on, className, aside = false }: { on: boolean; className?: string; aside?: boolean }) {
  const box = useRef<HTMLDivElement>(null);
  const lit = useRef(on);
  const wake = useRef<() => void>(() => {});
  const still = !!useReducedMotion();
  useEffect(() => {
    lit.current = on;
    wake.current();
  }, [on]);
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: "low-power" });
    } catch {
      return; // This computer has no 3D. The dark card stays, and everything else works.
    }
    renderer.setPixelRatio(Math.min(devicePixelRatio, 1.75));
    renderer.shadowMap.enabled = true;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.05;
    renderer.domElement.className = "absolute inset-0 size-full";
    el.append(renderer.domElement);
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(32, 1, 0.1, 60);
    const porch = build(scene);
    const pointer = { x: 0, y: 0 };
    const look = new THREE.Vector3();
    let glow = lit.current ? 1 : 0;
    let frame = 0;
    let last = 0;
    let seen = true;
    let placed = false;

    const draw = (ms: number) => {
      const t = ms / 1000;
      const step = Math.min(0.05, t - last);
      last = t;
      const goal = lit.current ? 1 : 0;
      glow = still ? goal : glow + (goal - glow) * Math.min(1, step * (goal ? 5 : 9));
      // An old lamp: it trembles a little when it comes on.
      const tremble = still || glow > 0.97 || !goal ? 1 : 0.75 + 0.25 * Math.sin(t * 47) * Math.sin(t * 31);
      const power = glow * tremble;
      porch.light.intensity = 50 * power;
      porch.glass.emissiveIntensity = 1.5 * power;
      porch.glass.opacity = 0.16 + 0.3 * power;
      porch.bulb.emissiveIntensity = 5 * power;
      porch.pane.emissiveIntensity = 0.55 * power;
      if (!still) {
        porch.lantern.rotation.z = Math.sin(t * 0.9) * 0.035;
        porch.lantern.rotation.x = Math.sin(t * 0.62 + 1) * 0.022;
      }
      for (const m of porch.moths) {
        const a = t * 1.5 + (m.userData.at as number);
        m.position.set(0.35 + Math.cos(a * 1.1) * (0.75 + 0.2 * Math.sin(a * 2.3)), 2.45 + Math.sin(a * 1.7) * 0.5, 1.15 + Math.sin(a) * 0.7);
        m.rotation.set(a * 3, Math.sin(a * 22) * 1.1, a);
        (m.material as THREE.MeshBasicMaterial).opacity = still ? 0 : 0.8 * power;
      }
      const wide = camera.aspect > 1.35;
      const far = wide ? 11.5 : 12.5 + Math.max(0, 0.9 - camera.aspect) * 6;
      camera.position.lerp(look.set((wide && aside ? -1.7 : 1.5) + pointer.x * 0.5, 0.9 + pointer.y * 0.25, far), still || !placed ? 1 : 0.06);
      placed = true;
      camera.lookAt(wide && aside ? -1.3 : 1.6, aside && !wide ? 2.1 : 0.95, 0);
      renderer.render(scene, camera);
    };
    const run = (ms: number) => {
      draw(ms);
      if (seen && !still) frame = requestAnimationFrame(run);
    };
    const start = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(run);
    };
    wake.current = () => still && start();
    const size = new ResizeObserver(() => {
      const { clientWidth: w, clientHeight: h } = el;
      if (!w || !h) return;
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      start();
    });
    size.observe(el);
    const view = new IntersectionObserver(([e]) => {
      seen = e.isIntersecting;
      if (seen) start();
    });
    view.observe(el);
    const move = (e: PointerEvent) => {
      pointer.x = (e.clientX / innerWidth) * 2 - 1;
      pointer.y = 1 - (e.clientY / innerHeight) * 2;
    };
    window.addEventListener("pointermove", move, { passive: true });
    return () => {
      cancelAnimationFrame(frame);
      wake.current = () => {};
      size.disconnect();
      view.disconnect();
      window.removeEventListener("pointermove", move);
      scene.traverse((o) => {
        if (!(o instanceof THREE.Mesh)) return;
        (o.geometry as THREE.BufferGeometry).dispose();
        for (const m of [o.material].flat() as THREE.Material[]) m.dispose();
      });
      renderer.dispose();
      renderer.domElement.remove();
    };
  }, [still, aside]);
  return <div ref={box} aria-hidden className={cn("absolute inset-0 overflow-hidden", className)} />;
}
