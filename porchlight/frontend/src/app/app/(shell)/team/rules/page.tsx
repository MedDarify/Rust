import { Suspense } from "react";
import { Rules } from "@/features/team/rules";

export const metadata = { title: "Contact rules" };
export default function Page() {
  return <Suspense><Rules /></Suspense>;
}
