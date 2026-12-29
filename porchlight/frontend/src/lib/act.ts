import { toast } from "sonner";
import { messageOf } from "@/lib/problem";

/** Runs a change that has no form of its own and says how it went. True when it worked. */
export async function act(change: { unwrap: () => Promise<unknown> }, done?: string) {
  try {
    await change.unwrap();
    if (done) toast.success(done);
    return true;
  } catch (e) {
    toast.error(messageOf(e));
    return false;
  }
}
