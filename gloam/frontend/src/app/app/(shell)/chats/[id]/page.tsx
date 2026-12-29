import { ChatPage } from "@/features/chat/chat";

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <ChatPage key={id} id={id} />;
}
