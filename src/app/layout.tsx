import type { Metadata } from "next";
import { Caveat, Courier_Prime, DM_Sans } from "next/font/google";
import "./globals.css";

const caveat = Caveat({ variable: "--font-caveat", subsets: ["latin"], weight: ["500", "700"] });
const courier = Courier_Prime({ variable: "--font-courier", subsets: ["latin"], weight: ["400", "700"] });
const dmSans = DM_Sans({ variable: "--font-dm-sans", subsets: ["latin"], weight: ["400", "500", "700"] });

export const metadata: Metadata = {
  title: "Recipes",
  description: "Your recipe box. Paste a TikTok, a reel or a link and get the recipe written down.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${caveat.variable} ${courier.variable} ${dmSans.variable}`}>
      <body>{children}</body>
    </html>
  );
}
