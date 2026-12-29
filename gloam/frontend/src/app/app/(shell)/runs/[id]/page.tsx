import { RunPage } from "@/features/agents/run";

export const metadata = { title: "Run" };
export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <RunPage key={id} id={Number(id) || 0} />;
}
