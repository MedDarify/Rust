"use client";

import { useEffect, useRef } from "react";
import * as THREE from "three";
import { cn } from "cn";

export type OrbState = "rest" | "listen" | "think" | "speak";
const VERT = /* glsl */ `
uniform float t, push;
varying vec3 nrm, eye;
varying float high;
vec3 mod289(vec3 x) { return x - floor(x / 289.) * 289.; }
vec4 mod289(vec4 x) { return x - floor(x / 289.) * 289.; }
vec4 perm(vec4 x) { return mod289((x * 34. + 1.) * x); }
float snoise(vec3 v) {
  const vec2 C = vec2(1. / 6., 1. / 3.);
  vec3 i = floor(v + dot(v, C.yyy)), x0 = v - i + dot(i, C.xxx);
  vec3 g = step(x0.yzx, x0.xyz), l = 1. - g;
  vec3 i1 = min(g.xyz, l.zxy), i2 = max(g.xyz, l.zxy);
  vec3 x1 = x0 - i1 + C.xxx, x2 = x0 - i2 + C.yyy, x3 = x0 - .5;
  i = mod289(i);
  vec4 p = perm(perm(perm(i.z + vec4(0., i1.z, i2.z, 1.)) + i.y + vec4(0., i1.y, i2.y, 1.)) + i.x + vec4(0., i1.x, i2.x, 1.));
  vec4 j = p - 49. * floor(p / 49.), x_ = floor(j / 7.), y_ = floor(j - 7. * x_);
  vec4 x = (x_ * 2. + .5) / 7. - 1., y = (y_ * 2. + .5) / 7. - 1., h = 1. - abs(x) - abs(y);
  vec4 b0 = vec4(x.xy, y.xy), b1 = vec4(x.zw, y.zw), s0 = floor(b0) * 2. + 1., s1 = floor(b1) * 2. + 1., sh = -step(h, vec4(0.));
  vec4 a0 = b0.xzyw + s0.xzyw * sh.xxyy, a1 = b1.xzyw + s1.xzyw * sh.zzww;
  vec3 g0 = vec3(a0.xy, h.x), g1 = vec3(a0.zw, h.y), g2 = vec3(a1.xy, h.z), g3 = vec3(a1.zw, h.w);
  vec4 n = 1.79284291400159 - .85373472095314 * vec4(dot(g0, g0), dot(g1, g1), dot(g2, g2), dot(g3, g3));
  g0 *= n.x; g1 *= n.y; g2 *= n.z; g3 *= n.w;
  vec4 m = max(.6 - vec4(dot(x0, x0), dot(x1, x1), dot(x2, x2), dot(x3, x3)), 0.);
  m *= m;
  return 42. * dot(m * m, vec4(dot(g0, x0), dot(g1, x1), dot(g2, x2), dot(g3, x3)));
}
float rise(vec3 p) { return snoise(p * 1.1 + t * .25) * (.055 + push * .2) + snoise(p * 2.7 - t * .55) * push * .11; }
void main() {
  high = rise(position);
  vec3 side = normalize(cross(normal, vec3(.31, .92, .2))), top = cross(normal, side);
  vec3 a = normalize(position + side * .02), b = normalize(position + top * .02);
  vec3 p = position * (1. + high);
  nrm = normalize(normalMatrix * cross(a * (1. + rise(a)) - p, b * (1. + rise(b)) - p));
  vec4 view = modelViewMatrix * vec4(p, 1.);
  eye = -normalize(view.xyz);
  gl_Position = projectionMatrix * view;
}`;
const FRAG = /* glsl */ `
varying vec3 nrm, eye;
varying float high;
uniform float t;
void main() {
  vec3 n = normalize(nrm);
  if (dot(n, eye) < 0.) n = -n;
  float rim = pow(1. - max(dot(n, eye), 0.), 2.1);
  float s = .5 + .5 * n.y + .22 * sin(n.x * 3. + t * .5) + high * 1.2;
  vec3 c = mix(vec3(.38, .30, .93), vec3(1., .45, .30), smoothstep(.12, .62, s));
  c = mix(c, vec3(1., .80, .47), smoothstep(.55, 1.12, s));
  c = mix(c, vec3(.98, .66, .85), .45 * smoothstep(.3, 1., .5 + .5 * n.x));
  c += rim * vec3(1., .93, .95) * .75;
  c += pow(max(dot(reflect(-normalize(vec3(-.5, .9, .7)), n), eye), 0.), 34.) * .65;
  gl_FragColor = vec4(c, 1.);
}`;

/** The voice of the app: a drop of evening light. It swells with the sound it hears or makes. */
export function Orb({ state, level, className }: { state: OrbState; level?: () => number; className?: string }) {
  const box = useRef<HTMLDivElement>(null);
  const now = useRef({ state, level });
  useEffect(() => {
    now.current = { state, level };
  }, [state, level]);
  useEffect(() => {
    const el = box.current!;
    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    } catch {
      return;
    }
    renderer.outputColorSpace = THREE.LinearSRGBColorSpace;
    renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
    renderer.domElement.setAttribute("aria-hidden", "true");
    Object.assign(renderer.domElement.style, { position: "absolute", inset: "0", width: "100%", height: "100%" });
    el.append(renderer.domElement);
    const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const u = { t: { value: 3 }, push: { value: 0 } };
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 20);
    camera.position.z = 5.1;
    const ball = new THREE.Mesh(new THREE.IcosahedronGeometry(1, 48), new THREE.ShaderMaterial({ uniforms: u, vertexShader: VERT, fragmentShader: FRAG }));
    scene.add(ball);
    let frame = 0;
    let last = 0;
    let seen = false;
    const draw = (at: number) => {
      const dt = Math.min(0.05, (at - last) / 1000);
      last = at;
      const { state: s, level: heard } = now.current;
      const beat = s === "speak" ? 0.42 + 0.3 * Math.sin(at / 130) * Math.sin(at / 310) : s === "think" ? 0.22 : s === "listen" ? 0.12 + (heard?.() ?? 0.25 + 0.15 * Math.sin(at / 260)) : 0.03;
      u.push.value += (beat - u.push.value) * Math.min(1, dt * 9);
      u.t.value += dt * (s === "think" ? 3.2 : s === "rest" ? 0.9 : 1.6);
      ball.rotation.y += dt * (s === "think" ? 1.5 : 0.18);
      const size = 1 + u.push.value * 0.12;
      ball.scale.setScalar(size);
      renderer.render(scene, camera);
      if (seen && !still) frame = requestAnimationFrame(draw);
    };
    const fit = new ResizeObserver(() => {
      if (!el.clientWidth || !el.clientHeight) return;
      renderer.setSize(el.clientWidth, el.clientHeight, false);
      camera.aspect = el.clientWidth / el.clientHeight;
      camera.updateProjectionMatrix();
      renderer.render(scene, camera);
    });
    fit.observe(el);
    const see = new IntersectionObserver(([e]) => {
      seen = e.isIntersecting;
      cancelAnimationFrame(frame);
      if (seen) frame = requestAnimationFrame(draw);
    });
    see.observe(el);
    return () => {
      seen = false;
      cancelAnimationFrame(frame);
      fit.disconnect();
      see.disconnect();
      ball.geometry.dispose();
      ball.material.dispose();
      renderer.dispose();
      renderer.domElement.remove();
    };
  }, []);
  return <div ref={box} className={cn("relative", className)} />;
}
