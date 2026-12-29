/** A small line without axes, for the shape of a trend. The numbers are next to it. */
export function Sparkline({ values, className }: { values: number[]; className?: string }) {
  if (values.length < 2) return null;
  const [width, height, edge] = [96, 32, 4];
  const top = Math.max(...values);
  const bottom = Math.min(...values);
  const points = values.map((value, index) => [
    edge + (index / (values.length - 1)) * (width - edge * 2),
    height - edge - ((value - bottom) / (top - bottom || 1)) * (height - edge * 2),
  ]);
  const line = points.map(([x, y]) => `${x.toFixed(1)} ${y.toFixed(1)}`).join("L");
  const [endX, endY] = points[points.length - 1];

  return (
    <svg viewBox={`0 0 ${width} ${height}`} aria-hidden className={className}>
      <path d={`M${line}V${height}H${edge}Z`} className="fill-chart-1/12" />
      <path d={`M${line}`} className="fill-none stroke-chart-1" strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
      <circle cx={endX} cy={endY} r={3.5} className="fill-chart-1 stroke-card" strokeWidth={1.5} />
    </svg>
  );
}
