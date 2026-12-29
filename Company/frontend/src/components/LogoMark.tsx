/** Three storeys, each wider than the last. The bottom one is done. */
export default function LogoMark({ className = "size-7" }: { className?: string }) {
  return (
    <svg viewBox="0 0 28 28" className={className} aria-hidden="true">
      <rect x="2" y="3" width="11" height="6.4" rx="3.2" fill="currentColor" opacity="0.35" />
      <rect x="2" y="10.8" width="17" height="6.4" rx="3.2" fill="currentColor" />
      <rect x="2" y="18.6" width="24" height="6.4" rx="3.2" fill="var(--color-signal)" />
    </svg>
  );
}
