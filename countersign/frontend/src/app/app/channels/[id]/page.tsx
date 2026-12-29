import type { Metadata } from "next";
import { ChannelPage } from "@/features/channel";

export const metadata: Metadata = { title: "Channel" };

export default function Page() {
  return <ChannelPage />;
}
