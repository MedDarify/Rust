import { cn } from "cn";

/** A flat drawing of a truck from the side, in its own colour. For lists, where a 3D model would be too much. */
export function TruckMark({ color, cold, className }: { color: string; cold?: boolean; className?: string }) {
  return (
    <svg aria-hidden viewBox="0 0 240 74" className={cn("text-ink", className)}>
      <ellipse cx="120" cy="69" rx="112" ry="3" fill="currentColor" opacity=".1" />
      <path d="M6 24c0-9 5-16 14-17l24-3c5-.6 8 2 8 7v45H6z" fill={color} />
      <path d="M44 4c5-.6 8 2 8 7v45h-5V4z" fill="#000" opacity=".12" />
      <path d="M9 26c1-6 4-10 10-11l11-1.500v16L9 32z" fill="#1b2230" />
      <path d="M33 14v41" stroke="#000" strokeOpacity=".16" fill="none" />
      <path d="M4 48h47v9H4z" fill="#2a2a28" />
      <path d="M5 45h6v4H5z" fill="#ffe9a6" />
      <path d="M52 52h176v5H52z" fill="#3a3a37" />
      <rect x="60" y="3" width="172" height="49" rx="2.500" fill={cold ? "#fdfdfb" : color} />
      <rect x="60" y="3" width="172" height="49" rx="2.500" fill="none" stroke="#000" strokeOpacity=".16" />
      {cold ? <><path d="M53 9h7v24h-7z" fill="#8d9697" /><path d="M60 39h172v3H60z" fill="var(--c4)" /></> : <path d="M78 5v45M96 5v45M114 5v45M132 5v45M150 5v45M168 5v45M186 5v45M204 5v45M218 5v45" stroke="#000" strokeOpacity=".08" fill="none" />}
      <g transform="translate(139 19)"><rect width="16" height="16" rx="4.500" fill="#131312" /><path d="M3.500 5l2.300 6L8 6.500 10.200 11 12.500 5" fill="none" stroke="#fff" strokeWidth="1.700" strokeLinejoin="round" strokeLinecap="round" /></g>
      {[20, 66, 176, 196, 216].map((x) => <g key={x}><circle cx={x} cy="59" r="8.500" fill="#1a1a19" /><circle cx={x} cy="59" r="4" fill="#b9b9b3" /><circle cx={x} cy="59" r="1.500" fill="#1a1a19" /></g>)}
    </svg>
  );
}
