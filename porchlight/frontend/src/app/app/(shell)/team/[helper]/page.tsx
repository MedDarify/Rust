import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Helper } from "@/features/team/helper";
import type { HelperId } from "@/gen/views";
import { HELPERS } from "@/lib/names";

const isHelper = (id: string): id is HelperId => Object.hasOwn(HELPERS, id);
export async function generateMetadata({ params }: PageProps<"/app/team/[helper]">): Promise<Metadata> {
  const { helper } = await params;
  return { title: isHelper(helper) ? HELPERS[helper].name : "Not found" };
}
export default async function Page({ params }: PageProps<"/app/team/[helper]">) {
  const { helper } = await params;
  if (!isHelper(helper)) notFound();
  return <Helper id={helper} />;
}
