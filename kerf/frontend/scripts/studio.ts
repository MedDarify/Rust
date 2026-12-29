/** The photo studio for scripts/pictures.mjs: one machine, soft light, no background. */
import * as THREE from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { build } from "../src/components/three/machines";

const q = new URLSearchParams(location.search);
const [w, h] = [innerWidth, innerHeight];
const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
renderer.setPixelRatio(devicePixelRatio);
renderer.setSize(w, h);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;
document.body.append(renderer.domElement);

const scene = new THREE.Scene();
scene.environment = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(), 0.04).texture;
scene.environmentIntensity = 0.55;
const sun = new THREE.DirectionalLight("#fff8e8", 2.6);
sun.position.set(-4, 7, 5);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
Object.assign(sun.shadow.camera, { left: -4, right: 4, top: 4, bottom: -4 });
sun.shadow.radius = 6;
scene.add(sun);
const ground = new THREE.Mesh(new THREE.PlaneGeometry(30, 30), new THREE.ShadowMaterial({ opacity: 0.2 }));
ground.rotation.x = -Math.PI / 2;
ground.receiveShadow = true;
scene.add(ground);

const model = build(q.get("kind") ?? "MILL");
model.tick(Number(q.get("t") ?? 1.6));
model.lamp.color.set(q.get("lamp") ?? "#a8d60f");
model.lamp.emissive.set(q.get("lamp") ?? "#a8d60f");
if (q.has("off")) model.glow.forEach((g) => (g.visible = false));
scene.add(model.group);

// Fills the picture with the machine, whatever its size.
const box = new THREE.Box3().setFromObject(model.group);
const middle = box.getCenter(new THREE.Vector3());
const camera = new THREE.PerspectiveCamera(26, w / h, 0.1, 100);
const from = new THREE.Vector3(Number(q.get("x") ?? 0.55), 0.42, 1).normalize();
let far = 4;
for (; far < 30; far += 0.1) {
  camera.position.copy(middle).addScaledVector(from, far);
  camera.lookAt(middle);
  camera.updateMatrixWorld();
  let most = 0;
  for (let i = 0; i < 8; i++) {
    const p = new THREE.Vector3(i & 1 ? box.max.x : box.min.x, i & 2 ? box.max.y : box.min.y, i & 4 ? box.max.z : box.min.z).project(camera);
    most = Math.max(most, Math.abs(p.x), Math.abs(p.y));
  }
  if (most < 0.93) break;
}
renderer.render(scene, camera);
document.title = "ready";
