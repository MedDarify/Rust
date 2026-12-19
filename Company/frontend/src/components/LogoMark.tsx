/** Three stacked floors; the top one is the signal colour. */
export default function LogoMark({ className = "h-7 w-7" }: { className?: string }) {
  return (
    <svg viewBox="0 0 28 28" className={className} aria-hidden="true">
      <rect x="6" y="3" width="16" height="6" rx="1" fill="var(--color-signal)" />
      <rect x="3" y="11" width="22" height="6" rx="1" fill="currentColor" />
      <rect x="6" y="19" width="16" height="6" rx="1" fill="currentColor" />
    </svg>
  );
}