import type { Network, Point } from "@/lib/types";
import type { MapLine, MapMark } from "./map";

export const NETWORK_TONE: Record<string, MapMark["tone"]> = { OK: "ink", RISK: "warn", LATE: "bad" };
const STATE: Record<string, string> = { OK: "on time", RISK: "at risk", LATE: "late" };

/** Every road and truck of the company. `keep` picks some of the trucks. */
export function networkMap(net: Network | undefined, keep: (state: string) => boolean = () => true, warehouses = false) {
  const lines: MapLine[] = (net?.roads ?? []).flatMap((r) => [{ id: r.id, kind: "road" as const, points: r.line }, ...(r.jam ? [{ id: `${r.id}!`, kind: "jam" as const, points: r.line }] : [])]);
  const marks: MapMark[] = (net?.trucks ?? []).filter((t) => keep(t.state)).map((t) => ({ id: t.shipment, at: { lat: t.lat, lng: t.lng }, kind: t.cold ? "cold" : "truck", tone: NETWORK_TONE[t.state] ?? "ink", name: `${t.shipment}, ${t.from} to ${t.to}, ${STATE[t.state] ?? "on time"}`, ...(t.state !== "OK" && { text: t.shipment }) }));
  if (warehouses) marks.unshift(...(net?.sites ?? []).map((s) => ({ id: s.id, at: { lat: s.lat, lng: s.lng }, kind: "place" as const, name: `${s.name}, ${s.city}` })));
  const look: Point[] = (net?.roads ?? []).flatMap((r) => [r.line[0], r.line.at(-1)!]);
  return { lines, marks, look };
}
