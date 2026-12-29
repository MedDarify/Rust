import { ArrowLeft } from "lucide-react";
import Link from "next/link";

export function BackLink({ href, children }: { href: string; children: React.ReactNode }) {
  return <Link href={href} className="mb-2 inline-flex h-8 items-center gap-1.5 rounded-lg pr-2 text-sm text-soft outline-none hover:text-ink focus-visible:ring-3 focus-visible:ring-ring/50"><ArrowLeft className="size-4" aria-hidden />{children}</Link>;
}
