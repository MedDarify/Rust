import * as THREE from "three";
import type { Recipe } from "@/gen/views";

const FORMS = ["BLOOM", "DUNES", "ORB", "RIBBON", "FACETS", "HORIZON"];
export const SIZES: Record<Recipe["ratio"], [number, number]> = { "1:1": [1, 1], "4:3": [4, 3], "16:9": [16, 9], "3:4": [3, 4] };

const FRAG = /* glsl */ `
precision highp float;
varying vec2 at;
uniform float seed, light, soft, grain, count, wide;
uniform int form;
uniform vec3 c[5];
#define PI 3.14159265

float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21) + seed * .0137); p += dot(p, p + 45.32); return fract(p.x * p.y); }
vec2 hash2(vec2 p) { return vec2(hash(p), hash(p + 17.7)); }
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * f * (f * (f * 6. - 15.) + 10.);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
}
float fbm(vec2 p) { float v = 0., a = .5; for (int i = 0; i < 5; i++) { v += a * noise(p); p = mat2(1.6, 1.2, -1.2, 1.6) * p; a *= .5; } return v; }
vec3 ramp(float t) {
  t = clamp(t, 0., .9999) * 4.;
  vec3 v = c[0];
  for (int i = 0; i < 4; i++) v = mix(v, c[i + 1], smoothstep(0., 1., clamp(t - float(i), 0., 1.)));
  return v;
}
/* A quiet ground from the light colours. */
vec3 ground(vec2 p) {
  float n = fbm(p * 1.1 + 3.), m = fbm(p * .8 - n);
  vec3 v = mix(c[3], c[4], smoothstep(.15, .75, m + p.y * .25));
  return mix(v, c[1], .35 * smoothstep(.45, .8, n));
}
float edge() { return mix(.004, .05, soft * soft); }

vec3 bloom(vec2 p) {
  vec3 v = ground(p) * mix(.97, 1.03, p.y);
  vec2 mid = vec2(.0, .02) + (hash2(vec2(3.)) - .5) * .12;
  vec2 q = p - mid;
  v *= 1. - .34 * smoothstep(.62, .0, length(q - vec2(.03, -.07)));
  for (int k = 0; k < 6; k++) {
    float f = float(k) / 5.;
    float a = atan(q.y, q.x) + hash(vec2(float(k), 1.)) * PI + f * 1.1;
    float n = count + floor(f * 1.6);
    float lobe = abs(cos(a * n * .5));
    float big = mix(.5, .085, pow(f, .8));
    float r = big * (.56 + .44 * pow(lobe, mix(.42, .75, f))) * (1. + .06 * (noise(vec2(cos(a), sin(a)) * 1.4 + f * 9.) - .5));
    float d = length(q);
    float shape = smoothstep(edge(), -edge() * .4, d - r);
    float shade = smoothstep(.1, 1., d / r);
    vec3 petal = mix(ramp(f * .7), ramp(f * .7 + .28), shade);
    petal *= mix(.76, 1.1, smoothstep(.0, .95, lobe) * .55 + shade * .45);
    petal += .13 * smoothstep(.75, 1., d / r) * lobe;
    petal += .05 * sin(a * n * 9.) * (1. - lobe * .6) * (1. - soft);
    float under = smoothstep(.09, -.02, d - r) * (1. - shape);
    v = mix(v, v * .66, under * .55);
    v = mix(v, petal, shape);
  }
  float seedy = smoothstep(.04 + edge(), .03, length(q));
  return mix(v, mix(c[1], vec3(1), .3) * (.75 + .4 * noise(q * 90.)), seedy);
}
vec3 dunes(vec2 p) {
  vec3 v = mix(mix(c[2], c[4], .5), c[1], smoothstep(.5, -.3, p.y));
  vec2 s = vec2((hash(vec2(9.)) - .5) * wide * .6, .22);
  v = mix(v, mix(c[1], vec3(1), .65), smoothstep(.115 + edge(), .112, length(p - s)));
  v += .22 * smoothstep(.5, .0, length(p - s)) * c[1];
  float n = count + 3.;
  for (float k = 0.; k < 15.; k++) {
    if (k >= n) break;
    float f = k / (n - 1.);
    float base = mix(.12, -.44, f);
    float h = base + (noise(vec2(p.x * mix(1.5, .9, f) + k * 7.3, k)) - .5) * mix(.2, .36, f) + .025 * sin(p.x * 3. + k * 2.1);
    float d = p.y - h;
    float in_ = smoothstep(edge() * .6, -edge() * .6, d);
    float slope = noise(vec2(p.x * mix(1.5, .9, f) + k * 7.3 + .03, k)) - noise(vec2(p.x * mix(1.5, .9, f) + k * 7.3 - .03, k));
    vec3 sand = mix(mix(c[4], c[1], .45), mix(c[0], c[3], f), smoothstep(-.05, 1., f));
    sand *= 1. + clamp(slope * 4., -.28, .3);
    sand = mix(sand * 1.16, sand * .8, smoothstep(0., -.34, d));
    sand *= 1. + .05 * (1. - soft) * sin((p.y - h * .8) * 210. + noise(p * 6.) * 7.);
    v = mix(v, sand, in_);
  }
  return v;
}
vec3 orbs(vec2 p) {
  vec3 v = ground(p);
  vec3 sun = normalize(vec3(-.55, .7, .62));
  for (float k = 0.; k < 12.; k++) {
    if (k >= count) break;
    vec2 o = k < .5 ? (hash2(vec2(1.)) - .5) * .14 : vec2((hash(vec2(k, 2.)) - .5) * wide * .86, (hash(vec2(k, 5.)) - .5) * .82);
    float r = k < .5 ? .3 : mix(.05, .15, hash(vec2(k, 8.)));
    vec2 q = p - o;
    float d = length(q);
    v *= 1. - .3 * smoothstep(r * 1.55, r * .5, length(q - vec2(.08, -.14) * r * 2.6));
    float in_ = smoothstep(r + edge() * .5, r - edge() * .5, d);
    vec3 nrm = vec3(q / r, sqrt(max(0., 1. - d * d / (r * r))));
    float lit = max(0., dot(nrm, sun));
    float rim = pow(1. - nrm.z, 2.4);
    float swirl = fbm(nrm.xy * 1.6 + k * 3. + nrm.z);
    vec3 ball = mix(ramp(swirl * 1.2 - .1), c[0], .25);
    ball *= .52 + .62 * lit;
    ball += rim * mix(c[1], c[4], .5) * .62;
    ball += pow(max(0., dot(reflect(-sun, nrm), vec3(0, 0, 1))), mix(60., 12., soft)) * .75;
    v = mix(v, ball, in_);
  }
  return v;
}
vec3 ribbons(vec2 p) {
  vec3 v = ground(p * .8);
  float turn = (hash(vec2(4.)) - .5) * 1.1;
  p = mat2(cos(turn), -sin(turn), sin(turn), cos(turn)) * p;
  float n = count * 2. + 3.;
  for (float k = 0.; k < 27.; k++) {
    if (k >= n) break;
    float f = k / n;
    float o = (f - .5) * .8;
    float x = p.x * (1.5 + hash(vec2(1.)) * .8);
    float y = o + .17 * sin(x * 1.7 + f * 3.4 + seed) + .1 * sin(x * 3.1 - f * 5. + seed * 1.7);
    float thick = .08 + .05 * sin(x * 2.1 + f * 7. + seed * .4);
    float d = (p.y - y) / thick;
    float in_ = smoothstep(1. + edge() * 8., 1. - edge() * 8., abs(d));
    vec3 silk = mix(ramp(f), ramp(f + .22), .5 + .5 * sin(x * 1.3 + f * 5.));
    float fold = .5 + .5 * d;
    silk *= .74 + .46 * fold;
    silk += .28 * pow(max(0., 1. - abs(d - .45) * 1.8), 3.) * mix(c[4], vec3(1), .5);
    v = mix(v, v * .72, smoothstep(1.75, .8, abs(d + .55)) * (1. - in_) * .38);
    v = mix(v, silk, in_ * mix(.96, .86, soft));
  }
  return v;
}
vec3 facets(vec2 p) {
  float size = count + 2.;
  vec2 g = p * size;
  vec2 cell = floor(g), f = fract(g);
  float a = 9., b = 9.;
  vec2 id = vec2(0), near = vec2(0);
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
    vec2 o = vec2(x, y), h = hash2(cell + o), r = o + h * .92 - f;
    float d = dot(r, r);
    if (d < a) { b = a; a = d; id = cell + o; near = r; } else if (d < b) b = d;
  }
  float gap = sqrt(b) - sqrt(a);
  vec2 tilt = hash2(id + 31.) - .5;
  vec2 mid = (g + near) / size;
  float tone = fbm(mid * 1.3 + 5.) * 1.15 + dot(mid, vec2(.25, .35)) - .1;
  vec3 v = ramp(tone + tilt.x * .3);
  v *= .84 + .3 * dot(normalize(vec3(tilt * 1.8, 1.)), normalize(vec3(-.5, .7, .6))) + dot(near, tilt) * .42;
  v += .34 * smoothstep(.1 + soft * .2, .0, gap) * mix(c[4], vec3(1), .6);
  v += .3 * pow(max(0., 1. - abs(dot(near, normalize(tilt + .001)) + .12) * 3.2), 4.) * (1. - soft * .7);
  return v;
}
vec3 horizon(vec2 p) {
  float line = -.12;
  vec2 s = vec2((hash(vec2(2.)) - .5) * wide * .5, line + .13 + hash(vec2(6.)) * .12);
  float up = p.y > line ? p.y : 2. * line - p.y;
  vec2 q = vec2(p.x, up);
  float water = step(p.y, line);
  q.x += water * (noise(vec2(p.x * 3., p.y * 70.)) - .5) * .09 * smoothstep(line, -.5, p.y);
  vec3 v = mix(mix(c[1], c[4], .25), c[0], smoothstep(line, line + .3, q.y));
  v = mix(v, c[2], smoothstep(line + .12, .5, q.y));
  v = mix(v, c[3], smoothstep(.2, .72, q.y) * .75);
  float d = length(q - s);
  v += .5 * smoothstep(.55, 0., d) * c[1] * .6;
  v = mix(v, mix(c[1], vec3(1), .7), smoothstep(.092 + edge(), .088, d));
  float cloud = 0.;
  for (float k = 0.; k < 4.; k++) cloud = max(cloud, smoothstep(.5, .78 + soft * .1, fbm(vec2(q.x * (1.1 + k * .3) + k * 5., q.y * (5. + k * 2.) + k * 3.))) * (1. - k * .18));
  v = mix(v, mix(c[4], c[1], .4) * 1.04, cloud * .62 * smoothstep(line, line + .12, q.y) * min(1., count / 5. + .3));
  v = mix(v, v * mix(vec3(1), c[3] * .8 + .15, .45), water);
  v += water * .22 * smoothstep(.13, .0, abs(p.x - s.x)) * step(.52, noise(vec2(p.x * 9., p.y * 95.))) * c[1];
  return v + .22 * smoothstep(.012 + edge(), .0, abs(p.y - line)) * c[1];
}
void main() {
  vec2 p = (at - .5) * vec2(wide, 1.);
  if (wide < 1.) p /= wide * 1.02;
  vec3 v = form == 0 ? bloom(p) : form == 1 ? dunes(p) : form == 2 ? orbs(p) : form == 3 ? ribbons(p) : form == 4 ? facets(p) : horizon(p);
  float k = (light - .6) * 2.;
  v = k > 0. ? mix(v, vec3(1) - (vec3(1) - v) * (vec3(1) - v), k * .55) : mix(v, pow(max(v, 0.), vec3(1.7)) * .72, -k * .95);
  v *= 1. - .16 * smoothstep(.35, 1., length(at - .5) * 1.25);
  v += (fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233)) + seed) * 43758.5453) - .5) * mix(.012, .17, grain);
  gl_FragColor = vec4(v, 1.);
}`;

type Tools = { renderer: THREE.WebGLRenderer; scene: THREE.Scene; camera: THREE.Camera; u: Record<string, { value: unknown }> };
let tools: Tools | null = null;
/** One renderer for all pictures. A browser only allows a few of them at once. */
function ready(): Tools {
  if (tools) return tools;
  const renderer = new THREE.WebGLRenderer({ antialias: false, preserveDrawingBuffer: true });
  renderer.outputColorSpace = THREE.LinearSRGBColorSpace;
  const u = { seed: { value: 0 }, light: { value: 0 }, soft: { value: 0 }, grain: { value: 0 }, count: { value: 0 }, wide: { value: 1 }, form: { value: 0 }, c: { value: [0, 1, 2, 3, 4].map(() => new THREE.Color()) } };
  const scene = new THREE.Scene();
  scene.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ uniforms: u, fragmentShader: FRAG, vertexShader: "varying vec2 at; void main() { at = uv; gl_Position = vec4(position.xy, 0., 1.); }", depthTest: false })));
  return (tools = { renderer, scene, camera: new THREE.Camera(), u });
}

/** Width and height in pixels for a picture with this longest side. */
export function sizeOf(ratio: Recipe["ratio"], longest: number): [number, number] {
  const [a, b] = SIZES[ratio];
  const k = longest / Math.max(a, b);
  return [Math.round(a * k), Math.round(b * k)];
}
/** Draws a recipe on a canvas of the page. The same recipe gives the same picture in every size. */
export function paint(recipe: Recipe, canvas: HTMLCanvasElement, longest: number) {
  const { renderer, scene, camera, u } = ready();
  const [w, h] = sizeOf(recipe.ratio, longest);
  renderer.setPixelRatio(1);
  renderer.setSize(w, h, false);
  // Whole numbers up to a million lose detail in a shader, so the seed is folded.
  Object.assign(u.seed, { value: (recipe.seed % 9973) / 7.31 });
  Object.assign(u.light, { value: recipe.light });
  Object.assign(u.soft, { value: recipe.soft });
  Object.assign(u.grain, { value: recipe.grain });
  Object.assign(u.count, { value: recipe.count });
  Object.assign(u.wide, { value: w / h });
  Object.assign(u.form, { value: Math.max(0, FORMS.indexOf(recipe.form)) });
  (u.c.value as THREE.Color[]).forEach((c, i) => c.setStyle(recipe.colors[i % recipe.colors.length], THREE.LinearSRGBColorSpace));
  renderer.render(scene, camera);
  canvas.width = w;
  canvas.height = h;
  canvas.getContext("2d")!.drawImage(renderer.domElement, 0, 0);
}
/** The picture as a PNG file, drawn again in full size. */
export function png(recipe: Recipe, longest = 2048): Promise<Blob> {
  const canvas = document.createElement("canvas");
  paint(recipe, canvas, longest);
  return new Promise((done, no) => canvas.toBlob((b) => (b ? done(b) : no(new Error("No picture"))), "image/png"));
}
