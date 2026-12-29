import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { cn } from "@/lib/utils";
import { initials } from "@/utils/format";
import { PersonLink } from "./PersonLink";

// Greens and grays that dark text reads on in both themes.
const TINTS = ["bg-[#2ddb7a]", "bg-[#bff3d5]", "bg-[#d6dfd9]", "bg-[#8fe3b3]", "bg-[#b4c2b9]", "bg-[#def7e8]"];

export function PersonAvatar({ name, className }: { name: string; className?: string }) {
  let hash = 0;
  for (const char of name) hash = (hash * 31 + char.charCodeAt(0)) >>> 0;
  return (
    <Avatar className={className} aria-hidden>
      <AvatarFallback className={cn("text-xs font-semibold text-ink", TINTS[hash % TINTS.length])}>
        {initials(name)}
      </AvatarFallback>
    </Avatar>
  );
}

/** Avatar, name and a second line, linking to the person's page when `id` is set. */
export function Person({ id, name, detail }: { id?: string; name: string; detail?: React.ReactNode }) {
  return (
    <span className="flex min-w-0 items-center gap-3">
      <PersonAvatar name={name} />
      <span className="min-w-0">
        {id ? (
          <PersonLink id={id} name={name} />
        ) : (
          <span className="block truncate font-medium">{name}</span>
        )}
        {detail && <span className="block truncate text-xs text-muted-foreground">{detail}</span>}
      </span>
    </span>
  );
}
