import { Document } from "@/features/docs/doc";

export const metadata = { title: "Document" };
export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <Document key={id} id={id} />;
}
