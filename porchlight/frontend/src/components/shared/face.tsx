import { cn } from "cn";
import { UserRound } from "lucide-react";
import type { Face as FaceView, Trade } from "@/gen/views";
import { TRADES } from "@/lib/names";

const SKIN = ["#f8d9c4", "#f0c2a0", "#dea57b", "#c4875d", "#95603f", "#6b432c"];
const HAIR = ["#2a211d", "#4b2f22", "#7b4a2b", "#b5763c", "#dbb56e", "#a8442a", "#94989b"];
const SHIRT = ["#14392f", "#2a62a5", "#cf672f", "#7d68d1", "#e8b93f", "#b84a72", "#5a6b64", "#f2f4f2"];
const BACK = ["#d8e8de", "#dbe6f5", "#fbe1cf", "#e5e0f7", "#f7ebc6", "#f6dbe4"];

type Hair = { back?: React.ReactNode; front: React.ReactNode };
const STYLES: Hair[] = [
  { front: <path d="M20 27c-1-10 5-15 12-15s13 5 12 15c-1-5-3-8-5-9-4 2-10 2-14 0-2 1-4 4-5 9z" /> },
  { front: <path d="M19.6 27.5c-2-11.5 5-16.5 13-16.5s13 5 11.8 16.5c-1-4-2-7-4-9-5 1-10-1-12-3-2 4-6.3 6-8.8 12z" /> },
  { back: <circle cx="32" cy="9.5" r="5.5" />, front: <path d="M20 26.5c0-9.5 5-13.5 12-13.5s12 4 12 13.5c-3-6-7-8-12-8s-9 2-12 8z" /> },
  { back: <path d="M18 28c0-11 6-17 14-17s14 6 14 17v21H18z" />, front: <path d="M20.3 27c0-8.5 5-13.5 11.7-13.5S43.7 18.5 43.7 27c-4-2-8-5-10-9-3 5-8.4 8-13.4 9z" /> },
  { back: <circle cx="32" cy="22.5" r="16" />, front: <path d="M20.4 26c1-6 5-9.5 11.6-9.5S42.6 20 43.6 26c2-9.5-4-14.5-11.6-14.5S18.4 16.5 20.4 26z" /> },
  { back: <path d="M18 27c0-11 6-16 14-16s14 5 14 16v11c0 2-2 3-4 3H22c-2 0-4-1-4-3z" />, front: <path d="M20.3 26.5c0-8.5 5-13 11.7-13s11.7 4.5 11.7 13c-6-3.5-17.4-3.5-23.4 0z" /> },
  { front: <path opacity="0.8" d="M20.5 25.5c.4-7.5 5-11 11.5-11s11.1 3.5 11.5 11c-2-4-5-6-11.5-6s-9.5 2-11.5 6z" /> },
  { back: <path d="M17 30c-1-13 6-19 15-19s16 6 15 19c3 5 1 8 2 12-4 4-9 3-10 1H25c-1 2-6 3-10-1 1-4-1-7 2-12z" />, front: <path d="M20.3 27.5C20.3 18 26 13.5 32 13.5s11.7 4.5 11.7 14c-3-1-5-4-6-7-3 4-12 4-17.4 7z" /> },
];
const HEAD = <path d="M20.5 26c0-7.5 4.8-12 11.5-12s11.5 4.5 11.5 12c0 8.5-5 15.5-11.5 15.5S20.5 34.5 20.5 26z" />;

/** A portrait drawn from six numbers. There are no photos in this app, and nobody in it is real. */
export function Face({ face, className }: { face: FaceView | null; className?: string }) {
  if (!face) return <span aria-hidden className={cn("grid size-9 shrink-0 place-items-center rounded-full bg-well text-soft [&_svg]:size-1/2", className)}><UserRound /></span>;
  const skin = SKIN[face.skin];
  const hair = HAIR[face.hair];
  const style = STYLES[face.style];
  const dark = face.skin > 3 ? "#f3d9c6" : "#3b2620";
  return (
    <svg viewBox="0 0 64 64" aria-hidden className={cn("size-9 shrink-0 rounded-full", className)} style={{ background: BACK[face.back] }}>
      <g fill={hair}>{style.back}</g>
      <path d="M27 36h10v14H27z" fill={skin} />
      <path d="M27 40.5c3 2.5 7 2.5 10 0v3.5c-3 2-7 2-10 0z" fill="#000" opacity="0.14" />
      <path d="M8 66c0-12 9-18 19-18.5 2 3.5 8 3.5 10 0C47 48 56 54 56 66z" fill={SHIRT[face.shirt]} />
      <g fill={skin}><circle cx="20.5" cy="29" r="2.6" /><circle cx="43.5" cy="29" r="2.6" />{HEAD}</g>
      {face.extra === 2 && <path d="M20.7 28.5c.6 8.5 5.3 13.6 11.3 13.6s10.7-5.1 11.3-13.6c-1.5 3.6-3.5 5.5-5.3 5.5-2 0-3.5-1-6-1s-4 1-6 1c-1.8 0-3.8-1.9-5.3-5.5z" fill={hair} opacity="0.92" />}
      <g fill={hair}>{style.front}</g>
      <g fill={face.skin > 3 ? "#1d120d" : "#2a1d18"}><ellipse cx="27.3" cy="28.5" rx="1.3" ry="1.6" /><ellipse cx="36.7" cy="28.5" rx="1.3" ry="1.6" /></g>
      <path d="M25 25.2q2.3-1.3 4.6 0M34.4 25.2q2.3-1.3 4.6 0" stroke={hair} strokeWidth="1" strokeLinecap="round" fill="none" />
      <path d="M32 29.5v3.2h-1.3" stroke="#000" strokeOpacity="0.25" strokeWidth="1" strokeLinecap="round" fill="none" />
      <path d="M28.8 36q3.2 2.8 6.4 0" stroke={face.extra === 2 ? "#fff" : dark} strokeOpacity={face.extra === 2 ? 0.85 : 0.75} strokeWidth="1.3" strokeLinecap="round" fill="none" />
      {face.extra === 1 && <g fill="none" stroke="#1c2622" strokeWidth="1.1"><circle cx="27.3" cy="28.6" r="3.9" /><circle cx="36.7" cy="28.6" r="3.9" /><path d="M31.2 28.3h1.6M23.4 28l-2.6-.8M40.6 28l2.6-.8" /></g>}
      {face.extra === 3 && <g fill="#e8b93f"><circle cx="20.5" cy="33" r="1.2" /><circle cx="43.5" cy="33" r="1.2" /></g>}
      {face.extra === 5 && <g fill="#000" opacity="0.2"><circle cx="24.5" cy="32.2" r="0.6" /><circle cx="26.3" cy="33.4" r="0.6" /><circle cx="37.7" cy="33.4" r="0.6" /><circle cx="39.5" cy="32.2" r="0.6" /></g>}
    </svg>
  );
}
/** Faces that overlap a little, for "eight people asked this". */
export function Faces({ faces, most = 4, className }: { faces: FaceView[]; most?: number; className?: string }) {
  return <span aria-hidden className={cn("flex", className)}>{faces.slice(0, most).map((f, i) => <Face key={i} face={f} className={cn("size-7 ring-2 ring-sheet", i && "-ml-2")} />)}</span>;
}
/** A business has no face, but a kind. */
export function TradeMark({ trade, className }: { trade: Trade; className?: string }) {
  const { icon: Icon } = TRADES[trade];
  return <span aria-hidden className={cn("grid size-9 shrink-0 place-items-center rounded-full bg-finder-soft text-finder [&_svg]:size-4", className)}><Icon /></span>;
}
