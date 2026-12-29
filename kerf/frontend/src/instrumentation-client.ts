import { initObserve } from "@nestjs/observe-browser/next";
import { hideInvites } from "@/lib/observe";

// Next.js runs this before the page starts. Without a key nothing is sent, as in development.
const publicKey = process.env.NEXT_PUBLIC_OBSERVE_KEY;
if (publicKey) {
  initObserve({
    publicKey,
    release: process.env.NEXT_PUBLIC_RELEASE,
    environment: "production",
    beforeSend: hideInvites,
    beforeSendSpan: hideInvites,
  });
}
