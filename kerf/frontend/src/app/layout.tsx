import type { Metadata, Viewport } from "next";
import { Onest } from "next/font/google";
import { ObserveRoutes } from "@nestjs/observe-browser/next";
import { Providers } from "@/components/providers";
import "./globals.css";

const onest = Onest({ subsets: ["latin", "latin-ext"], variable: "--font-onest" });

export const metadata: Metadata = {
  title: { default: "Kerf", template: "%s | Kerf" },
  description: "Runs a machine shop from the quote to the paid invoice, with agents that suggest and people who decide.",
};
export const viewport: Viewport = { themeColor: [{ media: "(prefers-color-scheme: light)", color: "#f8f9ee" }, { media: "(prefers-color-scheme: dark)", color: "#121210" }] };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={onest.variable} suppressHydrationWarning>
      <body className="min-h-dvh font-sans antialiased"><ObserveRoutes /><Providers>{children}</Providers></body>
    </html>
  );
}
