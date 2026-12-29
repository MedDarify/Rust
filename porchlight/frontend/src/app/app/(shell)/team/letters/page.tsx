import { Suspense } from "react";
import { Finding } from "@/features/team/finder";

export const metadata = { title: "Letters" };
export default function Page() {
  return <Suspense><Finding /></Suspense>;
}
