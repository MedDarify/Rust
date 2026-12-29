import { Suspense } from "react";
import { Scenes } from "@/features/settings/scenes";

export const metadata = { title: "Behind the scenes" };
export default function Page() {
  return <Suspense><Scenes /></Suspense>;
}
