import { Suspense } from "react";
import { Team } from "@/features/team/overview";

export const metadata = { title: "My AI team" };
export default function Page() {
  return <Suspense><Team /></Suspense>;
}
