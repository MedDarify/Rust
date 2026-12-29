import { ChatList } from "@/features/chat/list";

export const metadata = { title: "Chats" };
/** The list stays while the chat beside it changes. */
export default function ChatsLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex h-[calc(100dvh-10.5rem)] gap-4 lg:h-[calc(100dvh-2.5rem)]">
      <aside className="glass hidden w-72 shrink-0 rounded-3xl p-3.5 lg:block"><ChatList /></aside>
      {children}
    </div>
  );
}
