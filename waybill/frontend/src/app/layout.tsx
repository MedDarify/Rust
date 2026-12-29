import type { Metadata, Viewport } from "next";
import { Host_Grotesk } from "next/font/google";
import { Providers } from "@/components/providers";
import "./globals.css";

const host = Host_Grotesk({ subsets: ["latin", "latin-ext"], variable: "--font-host" });

export const metadata: Metadata = {
  title: { default: "Waybill", template: "%s | Waybill" },
  description: "Dispatch for a truck company. Six agents watch every load and ask before they do anything important.",
};
export const viewport: Viewport = { themeColor: [{ media: "(prefers-color-scheme: light)", color: "#e2e2df" }, { media: "(prefers-color-scheme: dark)", color: "#0b0b0a" }] };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={host.variable} suppressHydrationWarning>
      <body className="min-h-dvh font-sans antialiased"><Providers>{children}</Providers></body>
    </html>
  );
}
