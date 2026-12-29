import type { Metadata, Viewport } from "next";
import { Bricolage_Grotesque, Instrument_Sans, Mrs_Saint_Delafield } from "next/font/google";
import { Providers } from "@/components/providers";
import "./globals.css";

const instrument = Instrument_Sans({ variable: "--font-instrument", subsets: ["latin"] });
const bricolage = Bricolage_Grotesque({ variable: "--font-bricolage", subsets: ["latin"] });
const signature = Mrs_Saint_Delafield({ variable: "--font-signature", subsets: ["latin"], weight: "400" });

export const metadata: Metadata = {
  title: { default: "Countersign: store agents that ask before they act", template: "%s | Countersign" },
  description: "Five agents watch your stock, prices, refunds, orders and catalog. Anything risky comes to you as a slip to sign.",
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#f2f5f3" },
    { media: "(prefers-color-scheme: dark)", color: "#090c0a" },
  ],
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" suppressHydrationWarning className={`${instrument.variable} ${bricolage.variable} ${signature.variable} h-full antialiased`}>
      <body className="min-h-full">
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
