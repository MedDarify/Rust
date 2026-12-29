import type { Metadata, Viewport } from "next";
import { Hanken_Grotesk, Source_Serif_4 } from "next/font/google";
import { Providers } from "@/components/providers";
import "./globals.css";

const hanken = Hanken_Grotesk({ subsets: ["latin", "latin-ext"], variable: "--font-hanken" });
const source = Source_Serif_4({ subsets: ["latin", "latin-ext"], axes: ["opsz"], variable: "--font-source" });

export const metadata: Metadata = {
  title: { default: "Suture", template: "%s | Suture" },
  description: "Practice software for a group of clinics. One thread from the booking to the paid claim.",
};
export const viewport: Viewport = { themeColor: [{ media: "(prefers-color-scheme: light)", color: "#ffffff" }, { media: "(prefers-color-scheme: dark)", color: "#141c19" }] };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${hanken.variable} ${source.variable}`} suppressHydrationWarning>
      <body className="min-h-dvh font-sans antialiased"><Providers>{children}</Providers></body>
    </html>
  );
}
