import { Doorway } from "@/components/shell/outside";
import { JoinForm } from "@/features/auth";

export const metadata = { title: "Join", robots: { index: false } };
export default async function Page({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  return <Doorway><JoinForm token={token} /></Doorway>;
}
