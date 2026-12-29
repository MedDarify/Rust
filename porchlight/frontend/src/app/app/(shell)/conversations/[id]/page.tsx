import { Talk } from "@/features/talks/talk";

export const metadata = { title: "Conversation" };
export default async function Page({ params }: PageProps<"/app/conversations/[id]">) {
  return <Talk id={(await params).id} />;
}
