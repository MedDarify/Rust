import { Suspense } from "react";
import { Doorway } from "@/components/shell/outside";
import { LoginForm } from "@/features/auth";

export const metadata = { title: "Sign in" };
export default function Page() {
  return <Doorway><Suspense><LoginForm /></Suspense></Doorway>;
}
