import type { Metadata } from "next";
import { WorkCenterPage } from "@/features/floor";

export const metadata: Metadata = { title: "Machine" };

export default async function Page({ params }: PageProps<"/app/work-centers/[id]">) {
  const { id } = await params;
  return <WorkCenterPage id={id} />;
}
