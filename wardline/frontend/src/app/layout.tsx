import type { Metadata, Viewport } from "next";
import { Onest } from "next/font/google";
import { Providers } from "@/components/providers";
import "./globals.css";

const onest = Onest({ subsets: ["latin", "latin-ext"], variable: "--font-onest" });

export const metadata: Metadata = {
  title: { default: "Wardline", template: "%s | Wardline" },
  description: "Beds, visits, claims and staff of a hospital network in one place, with agents that suggest and people who decide.",
};
export const viewport: Viewport = { themeColor: [{ media: "(prefers-color-scheme: light)", color: "#dcefe4" }, { media: "(prefers-color-scheme: dark)", color: "#0c0f0e" }] };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={onest.variable} suppressHydrationWarning>
      <body className="min-h-dvh font-sans antialiased"><Providers>{children}</Providers></body>
    </html>
  );
}
