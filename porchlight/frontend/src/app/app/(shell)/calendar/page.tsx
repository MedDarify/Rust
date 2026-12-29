import { Suspense } from "react";
import { Calendar } from "@/features/calendar";

export const metadata = { title: "Calendar" };
export default function Page() {
  return <Suspense><Calendar /></Suspense>;
}
