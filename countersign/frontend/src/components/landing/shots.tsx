import { cn } from "cn";

/** A picture of the app in both themes. */
function Shot({ name, alt, width, height, eager, className }: { name: string; alt: string; width: number; height: number; eager?: boolean; className?: string }) {
  return (
    <>
      {(["light", "dark"] as const).map((t) => (
        // eslint-disable-next-line @next/next/no-img-element -- two themes, already the right size
        <img key={t} src={`/${name}-${t}.webp`} alt={alt} width={width} height={height} loading={eager ? "eager" : "lazy"} className={cn("block h-auto w-full", t === "light" ? "dark:hidden" : "hidden dark:block", className)} />
      ))}
    </>
  );
}

export function Desk({ name, alt, className }: { name: string; alt: string; className?: string }) {
  return <div className={cn("overflow-hidden rounded-2xl border bg-page shadow-[0_30px_80px_-30px_rgb(10_60_32/0.35)]", className)}><Shot name={name} alt={alt} width={1440} height={900} eager /></div>;
}

export function Phone({ name, alt, className }: { name: string; alt: string; className?: string }) {
  return <div className={cn("overflow-hidden rounded-[2.25rem] border-[7px] border-[#0a0f0c] bg-[#0a0f0c] shadow-[0_24px_60px_-20px_rgb(0_0_0/0.55)] ring-1 ring-white/20", className)}><Shot name={name} alt={alt} width={390} height={800} className="rounded-[1.8rem]" /></div>;
}
