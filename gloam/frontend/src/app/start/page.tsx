import { Doorway } from "@/components/shell/outside";
import { StartForm } from "@/features/auth";

export const metadata = { title: "Set up" };
export default function Page() {
  return <Doorway><StartForm /></Doorway>;
}
