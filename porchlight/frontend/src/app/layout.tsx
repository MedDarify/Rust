import type { Metadata, Viewport } from "next";
import { Figtree } from "next/font/google";
import { Providers } from "@/components/providers";
import "./globals.css";

const figtree = Figtree({ subsets: ["latin", "latin-ext"], variable: "--font-figtree" });

export const metadata: Metadata = {
  title: { default: "Porchlight", template: "%s | Porchlight" },
  description: "Six AI helpers for a small business. They answer the phone, the website and the mail, book visits, and ask you before they say something new.",
};
export const viewport: Viewport = { themeColor: [{ media: "(prefers-color-scheme: light)", color: "#edf2ef" }, { media: "(prefers-color-scheme: dark)", color: "#0b1210" }] };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={figtree.variable} suppressHydrationWarning>
      <body className="font-sans">
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
