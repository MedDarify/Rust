import { Suspense } from "react";
import { TalkList } from "@/features/talks/list";

export const metadata = { title: "Conversations" };
export default function Page() {
  return <Suspense><TalkList /></Suspense>;
}
