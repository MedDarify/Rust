import * as maplibre from "maplibre-gl";
import type { Point } from "@/lib/types";

/** What a line on the map means. The order is also the order of drawing. */
export type LineKind = "road" | "before" | "done" | "ahead" | "jam" | "better";
export type MapLine = { id: string; kind: LineKind; points: Point[] };
export type MapMark = {
  id: string;
  at: Point;
  kind: "truck" | "cold" | "stop" | "depot" | "from" | "to" | "place";
  tone?: "ink" | "warn" | "bad" | "brand";
  /** Shown inside a stop, and beside every other mark. */
  text?: string;
  /** What a screen reader says. */
  name: string;
  heading?: number;
};

export type Pad = { top: number; right: number; bottom: number; left: number };
type Look = { style: string; paper: string; water: string; green: string; town: string; street: string; label: string; halo: string; ink: string; bad: string; brand: string; quiet: string };
const LOOKS: Record<"light" | "dark", Look> = {
  light: { style: "positron", paper: "#f0f0ec", water: "#d9dad5", green: "#e6e8e1", town: "#e8e8e2", street: "#dddcd5", label: "#6b6b64", halo: "#f0f0ec", ink: "#1b1b19", bad: "#dc4530", brand: "#6a43e8", quiet: "#a5a59c" },
  dark: { style: "dark", paper: "#1d1d1c", water: "#121211", green: "#222220", town: "#242422", street: "#32322f", label: "#92928a", halo: "#1d1d1c", ink: "#eeeee9", bad: "#ee6a54", brand: "#9b80ff", quiet: "#6b6b64" },
};
const TILES = "https://tiles.openfreemap.org/styles";
/** Morocco, when there is nothing else to look at. */
const HOME: maplibre.LngLatBoundsLike = [[-10.2, 29.9], [-1.2, 36.1]];
const KINDS: LineKind[] = ["road", "before", "done", "ahead", "jam", "better"];

/** The base map in our paper colors. Without a network it is plain paper, and the routes still show. */
async function baseMap(look: Look): Promise<maplibre.StyleSpecification> {
  const plain: maplibre.StyleSpecification = { version: 8, sources: {}, layers: [{ id: "background", type: "background", paint: { "background-color": look.paper } }] };
  try {
    const r = await fetch(`${TILES}/${look.style}`, { signal: AbortSignal.timeout(6000) });
    if (!r.ok) return plain;
    const style = (await r.json()) as maplibre.StyleSpecification;
    style.layers = style.layers.filter((l) => !/shield|boundary_3|boundary_state|oneway|building|name-minor|name-path/.test(l.id));
    for (const l of style.layers) {
      if (l.type === "background") l.paint = { "background-color": look.paper };
      else if (l.type === "fill") l.paint = { ...l.paint, "fill-color": l.id.startsWith("water") ? look.water : /wood|park/.test(l.id) ? look.green : /residential/.test(l.id) ? look.town : look.paper };
      else if (l.type === "line" && /highway|road/.test(l.id)) l.paint = { ...l.paint, "line-color": look.street };
      else if (l.type === "symbol") l.paint = { ...l.paint, "text-color": look.label, "text-halo-color": look.halo };
    }
    return style;
  } catch {
    return plain;
  }
}

type Pin = { marker: maplibre.Marker; el: HTMLButtonElement; at: Point; mark: MapMark };
const SLIDE = 1600;

/** One map with our own lines and marks on it. React only tells it what to show. */
export class RoadMap {
  readonly map: maplibre.Map;
  private look: Look;
  private lines: MapLine[] = [];
  private pins = new Map<string, Pin>();
  private framed = "";
  private frame = 0;
  private gone = false;
  private readonly still = matchMedia("(prefers-reduced-motion: reduce)").matches;

  static async open(box: HTMLElement, dark: boolean, onPick: (id: string) => void) {
    const look = LOOKS[dark ? "dark" : "light"];
    return new RoadMap(box, look, await baseMap(look), onPick);
  }

  private constructor(box: HTMLElement, look: Look, style: maplibre.StyleSpecification, private readonly onPick: (id: string) => void) {
    this.look = look;
    this.map = new maplibre.Map({ container: box, style, bounds: HOME, attributionControl: { compact: true }, cooperativeGestures: matchMedia("(pointer: coarse)").matches, dragRotate: false, pitchWithRotate: false, maxZoom: 16, fadeDuration: 100 });
    this.map.touchZoomRotate.disableRotation();
    // The dark base map asks for a picture it does not have.
    this.map.on("styleimagemissing", ({ id }) => this.map.hasImage(id) || this.map.addImage(id, { width: 1, height: 1, data: new Uint8Array(4) }));
    this.map.on("load", () => {
      this.layers();
      this.draw();
    });
    // The credit line is folded away until somebody opens it.
    this.map.once("idle", () => box.querySelector(".maplibregl-ctrl-attrib")?.classList.remove("maplibregl-compact-show"));
  }

  private layers() {
    const { ink, bad, brand, quiet, paper } = this.look;
    this.map.addSource("lines", { type: "geojson", data: { type: "FeatureCollection", features: [] } });
    const width = (thin: number, wide: number): maplibre.ExpressionSpecification => ["interpolate", ["linear"], ["zoom"], 5, thin, 11, wide];
    const add = (id: string, kind: LineKind, paint: maplibre.LineLayerSpecification["paint"]) => this.map.addLayer({ id, type: "line", source: "lines", filter: ["==", ["get", "kind"], kind], layout: { "line-cap": paint?.["line-dasharray"] ? "butt" : "round", "line-join": "round" }, paint });
    add("road", "road", { "line-color": ink, "line-width": width(1, 2.4), "line-opacity": 0.55 });
    add("before", "before", { "line-color": quiet, "line-width": width(2, 2.6), "line-dasharray": [2, 1.4] });
    add("ahead-edge", "ahead", { "line-color": paper, "line-width": width(5, 8) });
    add("ahead", "ahead", { "line-color": ink, "line-width": width(2, 3.4), "line-opacity": 0.42 });
    add("done", "done", { "line-color": ink, "line-width": width(2.6, 4) });
    add("jam-glow", "jam", { "line-color": bad, "line-width": width(9, 15), "line-opacity": 0.2 });
    add("jam", "jam", { "line-color": bad, "line-width": width(3, 4.6) });
    add("better-edge", "better", { "line-color": paper, "line-width": width(5, 8) });
    add("better", "better", { "line-color": brand, "line-width": width(2.6, 4) });
  }

  set(lines: MapLine[], marks: MapMark[]) {
    this.lines = lines;
    this.draw();
    const now = new Set(marks.map((m) => m.id));
    for (const [id, pin] of this.pins) {
      if (now.has(id)) continue;
      pin.marker.remove();
      this.pins.delete(id);
    }
    const moves: { pin: Pin; from: Point; to: Point }[] = [];
    for (const mark of marks) {
      const pin = this.pins.get(mark.id);
      if (!pin) {
        const el = document.createElement("button");
        el.type = "button";
        el.addEventListener("click", (e) => {
          e.stopPropagation();
          this.onPick(mark.id);
        });
        dress(el, mark);
        const marker = new maplibre.Marker({ element: el, anchor: "center" }).setLngLat([mark.at.lng, mark.at.lat]).addTo(this.map);
        this.pins.set(mark.id, { marker, el, at: mark.at, mark });
        continue;
      }
      dress(pin.el, mark);
      pin.mark = mark;
      if (pin.at.lat !== mark.at.lat || pin.at.lng !== mark.at.lng) moves.push({ pin, from: pin.at, to: mark.at });
    }
    if (moves.length) this.slide(moves);
  }

  /** Trucks drive to their new place instead of jumping. */
  private slide(moves: { pin: Pin; from: Point; to: Point }[]) {
    cancelAnimationFrame(this.frame);
    const start = performance.now();
    const step = (t: number) => {
      const p = this.still ? 1 : Math.min(1, (t - start) / SLIDE);
      for (const { pin, from, to } of moves) {
        pin.at = { lat: from.lat + (to.lat - from.lat) * p, lng: from.lng + (to.lng - from.lng) * p };
        pin.marker.setLngLat([pin.at.lng, pin.at.lat]);
      }
      if (p < 1) this.frame = requestAnimationFrame(step);
    };
    this.frame = requestAnimationFrame(step);
  }

  pick(id: string) {
    for (const [key, { el, mark }] of this.pins) {
      const on = key === id;
      el.setAttribute("aria-pressed", String(on));
      el.style.zIndex = on ? "5" : mark.kind === "place" ? "1" : "2";
    }
  }

  private draw() {
    const source = this.map.getSource<maplibre.GeoJSONSource>("lines");
    source?.setData({ type: "FeatureCollection", features: [...this.lines].sort((a, b) => KINDS.indexOf(a.kind) - KINDS.indexOf(b.kind)).map((l) => ({ type: "Feature", properties: { kind: l.kind }, geometry: { type: "LineString", coordinates: l.points.map((p) => [p.lng, p.lat]) } })) });
  }

  /** Shows all these points. The same ones a second time change nothing, so the map stays where somebody moved it. */
  fit(points: Point[], key: string, pad: Pad, again = false) {
    if (!points.length || (key === this.framed && !again)) return;
    const first = this.framed === "";
    this.framed = key;
    const box = new maplibre.LngLatBounds();
    for (const p of points) box.extend([p.lng, p.lat]);
    // On a small map the padding may not eat up the map.
    const { clientWidth: w, clientHeight: h } = this.map.getContainer();
    const fit = (a: number, b: number, size: number) => (a + b > size * 0.6 ? (size * 0.6) / (a + b) : 1);
    const x = fit(pad.left, pad.right, w);
    const y = fit(pad.top, pad.bottom, h);
    this.map.fitBounds(box, { padding: { left: pad.left * x, right: pad.right * x, top: pad.top * y, bottom: pad.bottom * y }, maxZoom: 12.5, duration: first || this.still ? 0 : 900 });
  }
  zoom(by: number) {
    this.map.zoomTo(this.map.getZoom() + by, { duration: 250 });
  }
  resize() {
    this.map.resize();
  }
  close() {
    if (this.gone) return;
    this.gone = true;
    cancelAnimationFrame(this.frame);
    this.map.remove();
  }
}

const TRUCK = '<svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M14 18V6a2 2 0 0 0-2-2H4a2 2 0 0 0-2 2v11a1 1 0 0 0 1 1h2"/><path d="M15 18H9"/><path d="M19 18h2a1 1 0 0 0 1-1v-3.65a1 1 0 0 0-.22-.624l-3.48-4.35A1 1 0 0 0 17.52 8H14"/><circle cx="17" cy="18" r="2"/><circle cx="7" cy="18" r="2"/></svg>';
const COLD = '<svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" aria-hidden="true"><path d="M12 2v20M4 7l16 10M20 7 4 17"/></svg>';
const HOUSE = '<svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linejoin="round" aria-hidden="true"><path d="M3 21V9l9-6 9 6v12h-5v-8H8v8z"/></svg>';

/** The look of a mark lives in globals.css under .mark. */
function dress(el: HTMLButtonElement, m: MapMark) {
  const now = `${m.kind}|${m.tone}|${m.text}|${m.name}`;
  if (el.dataset.is === now) return;
  el.dataset.is = now;
  el.className = "mark maplibregl-marker maplibregl-marker-anchor-center";
  el.dataset.kind = m.kind;
  el.dataset.tone = m.tone ?? "ink";
  el.setAttribute("aria-label", m.name);
  const dot = document.createElement("span");
  dot.className = "mark-dot";
  if (m.kind === "stop") dot.textContent = m.text ?? "";
  else if (m.kind !== "place" && m.kind !== "from" && m.kind !== "to") dot.innerHTML = m.kind === "truck" ? TRUCK : m.kind === "cold" ? COLD : HOUSE;
  el.replaceChildren(dot);
  if (m.text && m.kind !== "stop") {
    const label = document.createElement("span");
    label.className = "mark-text";
    label.textContent = m.text;
    el.append(label);
  }
}
