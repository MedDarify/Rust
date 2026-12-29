import { cn } from "cn";
import type { Art } from "@/lib/types";

/** Small drawings of the products, so the app needs no photos. `c` is the product's own colour. */
const deep = "color-mix(in oklab, var(--c) 68%, #101815)";
const pale = "color-mix(in oklab, var(--c) 45%, #ffffff)";
const steel = "#8d9a95";
const wood = "#b98a55";

const DRAWINGS: Record<string, React.ReactNode> = {
  socks: (<><path d="M19 10h12v20l10 9a7 7 0 0 1-9 11L20 40a4 4 0 0 1-1-3z" fill="var(--c)" /><path d="M19 10h12v6H19z" fill={pale} /><path d="M41 39a7 7 0 0 1-9 11l-4-3.500z" fill={deep} /><path d="M19 21h12v3H19z" fill={pale} /></>),
  mug: (<><path d="M41 26h5a6 6 0 0 1 0 14h-6" fill="none" stroke="var(--c)" strokeWidth="4" /><path d="M16 18h27v26a5 5 0 0 1-5 5H21a5 5 0 0 1-5-5z" fill="var(--c)" /><path d="M15 16h29v4H15z" rx="2" fill={deep} /><path d="M21 25v15" stroke={pale} strokeWidth="2.500" strokeLinecap="round" /></>),
  candle: (<><path d="M20 26h24v22a3 3 0 0 1-3 3H23a3 3 0 0 1-3-3z" fill="var(--c)" /><path d="M20 26h24v5c-4 4-6-1-9 2s-6-2-9 1-4-1-6-1z" fill={pale} /><path d="M32 26v-5" stroke="#3b3630" strokeWidth="2" /><path d="M32 9c4 5 4.500 7 4.500 8.500a4.500 4.500 0 0 1-9 0C27.500 16 28 14 32 9z" fill="#f2a93b" /></>),
  bottle: (<><path d="M26 10h12v6H26z" fill={deep} /><path d="M24 18h16l3 7v24a4 4 0 0 1-4 4H25a4 4 0 0 1-4-4V25z" fill="var(--c)" /><path d="M21 34h22v8H21z" fill={pale} /><path d="M26 16h12v2H26z" fill={steel} /></>),
  beanie: (<><circle cx="32" cy="14" r="5" fill={pale} /><path d="M14 40c0-14 7-23 18-23s18 9 18 23z" fill="var(--c)" /><path d="M24 39c0-9 2-17 5-22M40 39c0-9-2-17-5-22" stroke={deep} strokeWidth="1.500" fill="none" /><rect x="12" y="38" width="40" height="11" rx="4" fill={deep} /></>),
  notebook: (<><rect x="17" y="11" width="31" height="42" rx="3" fill="var(--c)" /><path d="M17 14a3 3 0 0 1 3-3h4v42h-4a3 3 0 0 1-3-3z" fill={deep} /><rect x="29" y="19" width="14" height="8" rx="1" fill={pale} /><path d="M44 11v42" stroke={deep} strokeWidth="2" /></>),
  tote: (<><path d="M24 24v-5a8 8 0 0 1 16 0v5" fill="none" stroke={deep} strokeWidth="3" /><path d="M14 23h36l-3 27a3 3 0 0 1-3 3H20a3 3 0 0 1-3-3z" fill="var(--c)" /><path d="M24 34h16v9H24z" fill={pale} /></>),
  pan: (<><rect x="42" y="29" width="17" height="5" rx="2.500" fill="var(--c)" transform="rotate(-24 42 31)" /><circle cx="27" cy="36" r="18" fill="var(--c)" /><circle cx="27" cy="36" r="13.500" fill={deep} /><path d="M18 32a11 11 0 0 1 7-6" stroke={steel} strokeWidth="2" fill="none" strokeLinecap="round" /></>),
  apron: (<><path d="M25 12a7 7 0 0 0 14 0" fill="none" stroke={deep} strokeWidth="2.500" /><path d="M24 13h16v10c1 4 4 6 9 7l-2 21a2 2 0 0 1-2 2H19a2 2 0 0 1-2-2l-2-21c5-1 8-3 9-7z" fill="var(--c)" /><path d="M24 36h16v9a2 2 0 0 1-2 2H26a2 2 0 0 1-2-2z" fill={deep} /></>),
  lantern: (<><path d="M22 20a10 10 0 0 1 20 0" fill="none" stroke={steel} strokeWidth="2.500" /><rect x="22" y="18" width="20" height="6" rx="2" fill="var(--c)" /><path d="M24 24h16v18H24z" fill="#ffe9a6" /><path d="M32 28c3 4 3 5 3 6.500a3 3 0 0 1-6 0c0-1.500 0-2.500 3-6.500z" fill="#f2a93b" /><path d="M24 24v18M40 24v18" stroke="var(--c)" strokeWidth="2.500" /><rect x="19" y="42" width="26" height="9" rx="3" fill="var(--c)" /></>),
  blanket: (<><rect x="12" y="38" width="40" height="12" rx="5" fill={deep} /><rect x="12" y="27" width="40" height="12" rx="5" fill="var(--c)" /><rect x="12" y="16" width="40" height="12" rx="5" fill={pale} /><path d="M20 16v12M25 16v12M20 27v12M25 27v12M20 38v12M25 38v12" stroke="#fff" strokeOpacity=".55" strokeWidth="1.500" /></>),
  kettle: (<><path d="M22 20a11 11 0 0 1 20 0" fill="none" stroke={wood} strokeWidth="3.500" strokeLinecap="round" /><path d="M44 30c6 0 6-9 12-10" fill="none" stroke="var(--c)" strokeWidth="3.500" strokeLinecap="round" /><path d="M20 24h24l4 23a5 5 0 0 1-5 5H21a5 5 0 0 1-5-5z" fill="var(--c)" /><rect x="22" y="21" width="20" height="4" rx="2" fill={steel} /><path d="M24 31l-2 13" stroke={steel} strokeWidth="2" strokeLinecap="round" /></>),
  pack: (<><path d="M26 14a6 6 0 0 1 12 0" fill="none" stroke={deep} strokeWidth="3" /><path d="M17 24a10 10 0 0 1 10-10h10a10 10 0 0 1 10 10v25a4 4 0 0 1-4 4H21a4 4 0 0 1-4-4z" fill="var(--c)" /><path d="M17 27h30v5H17z" fill={deep} /><rect x="22" y="37" width="20" height="12" rx="2" fill={pale} /><path d="M32 27v9" stroke={wood} strokeWidth="3" /></>),
  vest: (<><path d="M24 11l8 6 8-6 8 5-2 13 3 4v18a2 2 0 0 1-2 2H17a2 2 0 0 1-2-2V33l3-4-2-13z" fill="var(--c)" /><path d="M32 17v36" stroke={pale} strokeWidth="2" /><path d="M16 28h32M15 36h34M15 44h34" stroke={deep} strokeWidth="1.500" /></>),
  bowl: (<><path d="M18 22h28a14 14 0 0 1-28 0z" fill={pale} /><path d="M10 31h44a22 19 0 0 1-44 0z" fill="var(--c)" /><rect x="24" y="49" width="16" height="4" rx="1.500" fill={deep} /><path d="M10 31h44v3H10z" fill={deep} /></>),
  soap: (<><rect x="12" y="24" width="40" height="24" rx="8" fill="var(--c)" /><rect x="19" y="30" width="26" height="12" rx="5" fill={pale} /><circle cx="45" cy="17" r="4" fill={pale} /><circle cx="37" cy="13" r="2.500" fill={pale} /></>),
  shirt: (<><path d="M23 12l9 5 9-5 12 8-5 10-5-2v23a2 2 0 0 1-2 2H23a2 2 0 0 1-2-2V28l-5 2-5-10z" fill="var(--c)" /><path d="M27 15v38M37 15v38M21 32h22M21 42h22" stroke={deep} strokeWidth="1.800" /><path d="M32 17v36" stroke={pale} strokeWidth="1.500" /></>),
  stool: (<><rect x="13" y="18" width="38" height="8" rx="3" fill="var(--c)" /><path d="M18 26l26 26M46 26L20 52" stroke={wood} strokeWidth="4" strokeLinecap="round" /><circle cx="32" cy="39" r="2.500" fill={steel} /></>),
  board: (<><path d="M29 9h6a3 3 0 0 1 3 3v6h7a4 4 0 0 1 4 4v28a4 4 0 0 1-4 4H19a4 4 0 0 1-4-4V22a4 4 0 0 1 4-4h7v-6a3 3 0 0 1 3-3z" fill="var(--c)" /><circle cx="32" cy="14" r="2" fill={deep} /><path d="M22 24v24M31 24v24M41 24v24" stroke={deep} strokeOpacity=".5" strokeWidth="1.500" /></>),
  loop: (<><circle cx="32" cy="18" r="8" fill="none" stroke={steel} strokeWidth="3.500" /><path d="M27 25h10l2 25a4 4 0 0 1-4 4h-6a4 4 0 0 1-4-4z" fill="var(--c)" /><circle cx="32" cy="32" r="2" fill={pale} /><path d="M32 38v11" stroke={pale} strokeWidth="1.500" strokeDasharray="2 2" /></>),
  jacket: (<><path d="M23 14c2-5 16-5 18 0l10 7 2 27h-8V32v19a2 2 0 0 1-2 2H21a2 2 0 0 1-2-2V32v16h-8l2-27z" fill="var(--c)" /><path d="M23 14c3 7 15 7 18 0-3-5-15-5-18 0z" fill={deep} /><path d="M32 20v33" stroke={pale} strokeWidth="2" /><path d="M23 40h6M35 40h6" stroke={deep} strokeWidth="2" /></>),
  tarp: (<><path d="M32 14L7 47h50z" fill="var(--c)" /><path d="M32 14l11 33H57z" fill={deep} /><path d="M32 12v39" stroke={wood} strokeWidth="3" /><path d="M7 47l-3 5M57 47l3 5" stroke={steel} strokeWidth="2" /></>),
  pillow: (<><path d="M14 17c12 3 24 3 36 0 3 10 3 20 0 30-12-3-24-3-36 0-3-10-3-20 0-30z" fill="var(--c)" /><path d="M22 24h20M22 32h20M22 40h20" stroke={pale} strokeWidth="2.500" strokeDasharray="5 3" /></>),
  match: (<><rect x="16" y="28" width="32" height="24" rx="2" fill="var(--c)" /><path d="M16 44h32v5H16z" fill={deep} /><path d="M24 28V15M32 28V11M40 28V15" stroke={wood} strokeWidth="2.500" /><circle cx="24" cy="14" r="3" fill={deep} /><circle cx="32" cy="10" r="3" fill={deep} /><circle cx="40" cy="14" r="3" fill={deep} /><rect x="22" y="33" width="20" height="7" rx="1" fill={pale} /></>),
  box: (<><path d="M12 23l20-9 20 9-20 9z" fill={pale} /><path d="M12 23l20 9v22l-20-9z" fill="var(--c)" /><path d="M52 23l-20 9v22l20-9z" fill={deep} /></>),
};

export function ProductArt({ art, tint, className }: Partial<Art> & { className?: string }) {
  return (
    <span
      aria-hidden
      className={cn("grid size-10 shrink-0 place-items-center rounded-lg", className)}
      style={{ "--c": tint ?? "#5F8A7A", background: "color-mix(in oklab, var(--c) 15%, var(--sheet))" } as React.CSSProperties}
    >
      <svg viewBox="0 0 64 64" className="size-[82%]">
        {DRAWINGS[art ?? "box"] ?? DRAWINGS.box}
      </svg>
    </span>
  );
}
