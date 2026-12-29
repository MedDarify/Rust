import { Suspense } from "react";
import { Results } from "@/features/results";

export const metadata = { title: "Results" };
export default function Page() {
  return <Suspense><Results /></Suspense>;
}
