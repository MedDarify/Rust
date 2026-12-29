"use client";

import { useTheme } from "next-themes";
import { useEffect, useRef } from "react";
import * as THREE from "three";
import { type Sky as Colors, skyAt, skyCss } from "@/lib/sky";

const FRAG = /* glsl */ `
precision highp float;
varying vec2 at;
uniform float t, wide;
uniform vec3 up, middle, glow, down;
float hash(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5453); }
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * f * (f * (f * 6. - 15.) + 10.);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
}
void main() {
  vec2 p = vec2(at.x * wide, at.y);
  float a = noise(p * 1.1 + vec2(t * .021, -t * .013));
  float b = noise(p * 1.7 + vec2(-t * .017, t * .024) + a * 1.6);
  vec2 q = p + (vec2(a, b) - .5) * .85;
  vec3 c = mix(down, middle, smoothstep(-.1, .55, q.y));
  c = mix(c, up, smoothstep(.45, 1.15, q.y + (b - .5) * .3));
  float sun = length((q - vec2(wide * (.74 + .05 * sin(t * .03)), .3)) * vec2(.8 / max(wide, .8), 1.));
  c = mix(c, glow, .95 * smoothstep(.62, 0., sun));
  float far = length((q - vec2(wide * .12, .74 + .04 * cos(t * .027))) * vec2(.8 / max(wide, .8), 1.));
  c = mix(c, mix(down, glow, .25), .7 * smoothstep(.55, 0., far));
  gl_FragColor = vec4(c + (hash(gl_FragCoord.xy) - .5) / 420., 1.);
}`;

/** Draws the sky small and slowly, and lets the browser enlarge it. It is soft anyway, and a laptop stays cool. */
class SkyView {
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene = new THREE.Scene();
  private readonly camera = new THREE.Camera();
  private readonly u = { t: { value: 40 }, wide: { value: 1.6 }, up: { value: new THREE.Color() }, middle: { value: new THREE.Color() }, glow: { value: new THREE.Color() }, down: { value: new THREE.Color() } };
  private readonly goal = [0, 1, 2, 3].map(() => new THREE.Color());
  private readonly still = matchMedia("(prefers-reduced-motion: reduce)").matches;
  private readonly size: ResizeObserver;
  private timer = 0;
  private last = 0;
  private fresh = true;

  constructor(private readonly canvas: HTMLCanvasElement) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: false, powerPreference: "low-power" });
    this.renderer.outputColorSpace = THREE.LinearSRGBColorSpace;
    const material = new THREE.ShaderMaterial({ uniforms: this.u, fragmentShader: FRAG, vertexShader: "varying vec2 at; void main() { at = uv; gl_Position = vec4(position.xy, 0., 1.); }", depthTest: false });
    this.scene.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), material));
    this.size = new ResizeObserver(() => this.fit());
    this.size.observe(canvas);
    document.addEventListener("visibilitychange", this.look);
  }
  private readonly look = () => {
    if (!document.hidden) this.draw();
  };
  private fit() {
    const { clientWidth: w, clientHeight: h } = this.canvas;
    if (!w || !h) return;
    const k = 200 / Math.max(w, h);
    this.renderer.setSize(Math.round(w * k), Math.round(h * k), false);
    this.u.wide.value = w / h;
    this.draw();
  }
  set(sky: Colors) {
    // The shader mixes the colours the way CSS does, so both skies look the same.
    sky.forEach((c, i) => this.goal[i].setStyle(c, THREE.LinearSRGBColorSpace));
    if (this.fresh || this.still) this.ease(1);
    this.fresh = false;
    this.draw();
  }
  private ease(k: number) {
    [this.u.up, this.u.middle, this.u.glow, this.u.down].forEach((c, i) => c.value.lerp(this.goal[i], k));
  }
  private draw() {
    clearTimeout(this.timer);
    const now = performance.now();
    const dt = Math.min(0.2, (now - this.last) / 1000);
    this.last = now;
    if (!this.still) this.u.t.value += dt;
    this.ease(1 - Math.exp(-dt * 3.2));
    this.renderer.render(this.scene, this.camera);
    if (!this.still && !document.hidden) this.timer = window.setTimeout(() => requestAnimationFrame(() => this.draw()), 45);
  }
  close() {
    clearTimeout(this.timer);
    this.draw = () => {};
    document.removeEventListener("visibilitychange", this.look);
    this.size.disconnect();
    this.renderer.dispose();
  }
}

/** The sky behind the whole app. `hour` is the time of day it shows. */
export function Sky({ hour, dark: always }: { hour: number; dark?: boolean }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const view = useRef<SkyView | null>(null);
  const { resolvedTheme } = useTheme();
  const dark = always ?? resolvedTheme === "dark";
  useEffect(() => {
    try {
      view.current = new SkyView(canvas.current!);
    } catch {
      return; // no WebGL here, the CSS sky stays
    }
    return () => {
      view.current?.close();
      view.current = null;
    };
  }, []);
  useEffect(() => view.current?.set(skyAt(hour, dark)), [hour, dark]);
  return (
    <div aria-hidden className="fixed inset-0 -z-10 overflow-hidden" suppressHydrationWarning style={{ background: skyCss(skyAt(hour, dark)) }}>
      <canvas ref={canvas} className="size-full" />
    </div>
  );
}
