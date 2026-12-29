import { cn } from "cn";

/** From Aceternity UI (Bento Grid). */
export function BentoGrid({ className, children }: { className?: string; children: React.ReactNode }) {
  return <div className={cn("grid gap-4 md:grid-cols-6", className)}>{children}</div>;
}
export function BentoCard({ className, title, children, picture }: { className?: string; title: string; children: React.ReactNode; picture: React.ReactNode }) {
  return (
    <article className={cn("lift flex flex-col overflow-hidden rounded-2xl bg-sheet", className)}>
      <div className="min-h-48 flex-1 p-5 pb-0 sm:p-6 sm:pb-0">{picture}</div>
      <div className="p-5 sm:p-6">
        <h3 className="wide text-lg font-semibold">{title}</h3>
        <p className="mt-1 max-w-[52ch] text-sm leading-relaxed text-soft">{children}</p>
      </div>
    </article>
  );
}
