import type { Metadata, Viewport } from "next";
import { Onest } from "next/font/google";
import { Providers } from "@/components/providers";
import "./globals.css";

const onest = Onest({ subsets: ["latin", "latin-ext"], variable: "--font-onest" });

export const metadata: Metadata = {
  title: { default: "Gloam", template: "%s | Gloam" },
  description: "One quiet place to ask your files, write documents, draw pictures and let agents do the small work.",
};
export const viewport: Viewport = { themeColor: [{ media: "(prefers-color-scheme: light)", color: "#dfe6f6" }, { media: "(prefers-color-scheme: dark)", color: "#0c0d16" }], viewportFit: "cover" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={onest.variable} suppressHydrationWarning>
      <body className="min-h-dvh font-sans antialiased"><Providers>{children}</Providers></body>
    </html>
  );
}
