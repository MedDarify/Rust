import type { Metadata } from "next";
import { SignupPage } from "@/features/auth";

export const metadata: Metadata = { title: "Open a store" };

export default function Page() {
  return <SignupPage />;
}
