import { AgentPage } from "@/features/agents/agent";

export const metadata = { title: "Agent" };
export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <AgentPage key={id} id={id} />;
}
