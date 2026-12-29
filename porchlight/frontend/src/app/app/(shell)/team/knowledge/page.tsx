import { Suspense } from "react";
import { Knowledge } from "@/features/team/knowledge";

export const metadata = { title: "Business info" };
export default function Page() {
  return <Suspense><Knowledge /></Suspense>;
}
