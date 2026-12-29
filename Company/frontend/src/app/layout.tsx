import type { Metadata } from "next";
import { Figtree, Funnel_Display } from "next/font/google";
import "./globals.css";
import Providers from "@/components/Providers";
import { themeScript } from "@/core/theme";
import { siteName } from "@/types/site";
import { cn } from "@/lib/utils";

const display = Funnel_Display({ subsets: ["latin"], variable: "--font-funnel", display: "swap" });
const sans = Figtree({ subsets: ["latin"], variable: "--font-figtree", display: "swap" });

export const metadata: Metadata = {
  title: {
    default: `${siteName}: buildings, teams and tasks in one place`,
    template: `%s | ${siteName}`,
  },
  description:
    "Set up your company, its buildings and departments, add your people and hand out tasks.",
};

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html
      lang="en"
      className={cn(display.variable, sans.variable)}
      suppressHydrationWarning
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
      </head>
      <body>
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}