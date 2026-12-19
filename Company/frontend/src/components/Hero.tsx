import Link from "next/link";
import BuildingIllustration from "@/components/BuildingIllustration";
import { media } from "@/types/site";

export default function Hero() {
  return (
    <section className="mx-auto grid max-w-6xl items-center gap-12 px-5 pb-20 pt-12 lg:grid-cols-[1.05fr_1fr] lg:pt-20">
      <div>
        <h1 className="max-w-xl font-display text-5xl font-semibold leading-[1.04] tracking-tight text-ink md:text-6xl dark:text-zinc-50">
          Know who works where, and what they&rsquo;re working on.
        </h1>
        <p className="mt-6 max-w-lg text-lg leading-relaxed text-slate dark:text-zinc-400">
          Set up your company, its buildings and its departments. Add your people, give them roles,
          and hand out tasks they can act on.
        </p>
        <div className="mt-9 flex flex-wrap gap-3">
          <Link href="/sign-up" className="btn btn-primary">
            Create your company
          </Link>
          <Link href="/sign-in" className="btn btn-ghost">
            Sign in
          </Link>
        </div>
      </div>

      <div className="rounded-xl border border-line bg-vellum/50 p-4 text-ink shadow-sm dark:border-zinc-800 dark:bg-zinc-900/50 dark:text-zinc-100">
        {media.heroVideo ? (
          <video
            className="aspect-[4/3] w-full rounded-lg object-cover"
            src={media.heroVideo}
            poster={media.heroPoster ?? undefined}
            autoPlay
            muted
            loop
            playsInline
          />
        ) : (
          <BuildingIllustration className="mx-auto w-full max-w-xl" />
        )}
      </div>
    </section>
  );
}