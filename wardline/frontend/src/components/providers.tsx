"use client";

import { ThemeProvider } from "next-themes";
import { useEffect, useState } from "react";
import { Provider } from "react-redux";
import { Toaster } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { makeStore, setLocation } from "@/store";

const KEY = "wardline:location";

export function Providers({ children }: { children: React.ReactNode }) {
  const [store] = useState(makeStore);
  // The chosen location stays on this computer.
  useEffect(() => {
    try {
      const saved = localStorage.getItem(KEY);
      if (saved) store.dispatch(setLocation(saved));
    } catch {}
    let last = store.getState().ui.location;
    return store.subscribe(() => {
      const { location } = store.getState().ui;
      if (location === last) return;
      last = location;
      try {
        localStorage.setItem(KEY, location);
      } catch {}
    });
  }, [store]);
  return (
    <ThemeProvider attribute="class" defaultTheme="system" enableSystem disableTransitionOnChange>
      <Provider store={store}>
        <TooltipProvider>{children}</TooltipProvider>
        <Toaster position="bottom-center" />
      </Provider>
    </ThemeProvider>
  );
}
