import { AudioLines, Bot, ChartNoAxesColumn, FileText, FolderKanban, House, Image as ImageIcon, LibraryBig, type LucideIcon, Mail, MessageSquare, Settings } from "lucide-react";

export type Place = { href: string; name: string; icon: LucideIcon; also?: string[] };
/** The dock on the left. `also` are the pages that belong to the same button. */
export const DOCK: Place[] = [
  { href: "/app", name: "Home", icon: House },
  { href: "/app/chats", name: "Chats", icon: MessageSquare },
  { href: "/app/studio", name: "Studio", icon: ImageIcon },
  { href: "/app/voice", name: "Voice", icon: AudioLines },
  { href: "/app/library", name: "Library", icon: LibraryBig, also: ["/app/documents", "/app/projects"] },
  { href: "/app/agents", name: "Agents", icon: Bot, also: ["/app/runs"] },
  { href: "/app/mail", name: "Mail", icon: Mail },
];
export const PHONE = [DOCK[0], DOCK[1], DOCK[2], DOCK[4]];
export const PAGES: Place[] = [
  ...DOCK,
  { href: "/app/documents", name: "Documents", icon: FileText },
  { href: "/app/projects", name: "Projects", icon: FolderKanban },
  { href: "/app/usage", name: "Usage and plans", icon: ChartNoAxesColumn },
  { href: "/app/settings", name: "Settings", icon: Settings },
];
export const isAt = (path: string, p: Place) => (p.href === "/app" ? path === "/app" : [p.href, ...(p.also ?? [])].some((h) => path === h || path.startsWith(`${h}/`)));
