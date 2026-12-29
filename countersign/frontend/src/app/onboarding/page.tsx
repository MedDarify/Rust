import type { Metadata } from "next";
import { OnboardingPage } from "@/features/onboarding";

export const metadata: Metadata = { title: "Set up your store" };

export default function Page() {
  return <OnboardingPage />;
}
