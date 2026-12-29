import { Suspense } from "react";
import { Login } from "@/features/public/auth";

export const metadata = { title: "Sign in" };
export default function Page() {
  return <Suspense><Login /></Suspense>;
}
