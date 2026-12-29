"use client";

import { MotionConfig } from "motion/react";
import { ThemeProvider } from "next-themes";
import { useState } from "react";
import { Provider } from "react-redux";
import { Toaster } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { makeStore } from "@/store";

export function Providers({ children }: { children: React.ReactNode }) {
  const [store] = useState(makeStore);
  return (
    <ThemeProvider attribute="class" defaultTheme="light" enableSystem disableTransitionOnChange>
      <MotionConfig reducedMotion="user">
        <Provider store={store}>
          <TooltipProvider>{children}</TooltipProvider>
          <Toaster position="bottom-right" />
        </Provider>
      </MotionConfig>
    </ThemeProvider>
  );
}
