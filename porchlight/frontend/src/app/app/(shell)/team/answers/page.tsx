import { Suspense } from "react";
import { Approve } from "@/features/team/answers";

export const metadata = { title: "Check and approve" };
export default function Page() {
  return <Suspense><Approve /></Suspense>;
}
