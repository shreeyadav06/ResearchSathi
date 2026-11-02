import type { Metadata, Viewport } from "next";
import { Plus_Jakarta_Sans } from "next/font/google";
import "./globals.css";

const plusJakartaSans = Plus_Jakarta_Sans({
  subsets: ["latin"],
  weight: ["300", "400", "500", "600", "700", "800"],
  variable: "--font-plus-jakarta",
  display: "swap",
  fallback: ["system-ui", "-apple-system", "BlinkMacSystemFont", "sans-serif"],
});

export const metadata: Metadata = {
  title: "ResearchRabbit | Re-imagine Research with an Interactive Rabbit Hole",
  description:
    "Jump from what you know to what you need to know. Visual citation networks, author collaborations, and personalized literature alerts across 320M+ academic papers.",
  keywords: [
    "academic discovery",
    "literature review",
    "citation network",
    "ResearchRabbit",
    "paper recommendations",
    "Zotero sync",
  ],
  icons: {
    icon: "/favicon.ico",
  },
};

export const viewport: Viewport = {
  themeColor: "#000000",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className={plusJakartaSans.variable}>
      <body className="min-h-screen font-sans bg-[#fafaf9] text-primary antialiased selection:bg-turq-50 selection:text-black">
        {children}
      </body>
    </html>
  );
}
