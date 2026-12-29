import type { Metadata } from "next";
import { Landing } from "@/features/landing";

export const metadata: Metadata = {
  title: { absolute: "Waybill, dispatch for truck companies" },
  description: "Software for the people who send trucks. Six agents watch every load and ask before they change anything.",
};

export default function Page() {
  return <Landing />;
}
