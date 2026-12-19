import type { Metadata } from "next";
import { Familjen_Grotesk, Public_Sans, Geist } from "next/font/google";
import "./globals.css";
import Providers from "@/components/Providers";
import { siteName } from "@/types/site";
import { cn } from "@/lib/utils";

const geist = Geist({subsets:['latin'],variable:'--font-sans'});


// import { siteName } from "@/config/site";

const display = Familjen_Grotesk({
  subsets: ["latin"],
  weight: ["500", "600", "700"],
  variable: "--font-familjen",
  display: "swap",
});

const sans = Public_Sans({
  subsets: ["latin"],
  variable: "--font-public",
  display: "swap",
});

export const metadata: Metadata = {
  title: `${siteName}: buildings, teams and tasks in one place`,
  description:
    "Set up your company, its buildings and departments, add your people and hand out tasks.",
};

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" className={cn(display.variable, sans.variable, "font-sans", geist.variable)}>
      <body>
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}