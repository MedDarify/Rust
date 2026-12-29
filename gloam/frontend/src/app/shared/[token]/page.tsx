import { Shared } from "@/features/shared";

export const metadata = { title: "Shared chat", robots: { index: false } };
export default async function Page({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  return <Shared token={token} />;
}
