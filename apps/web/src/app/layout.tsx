import type { Metadata, Viewport } from "next";
import "./globals.css";
import { SmoothScrollProvider } from "@/components/common/SmoothScrollProvider";

export const metadata: Metadata = {
  title: "ResearchSathi | Multilingual Academic Research Assistant & Synthesis Engine",
  description:
    "Cross-lingual academic discovery, PDF matrix synthesis, citation graph exploration, and split-screen Overleaf TeX Live writing workspace.",
  keywords: [
    "academic discovery",
    "literature review",
    "citation network",
    "ResearchSathi",
    "paper recommendations",
    "Overleaf",
    "LaTeX",
    "Tectonic",
  ],
  icons: {
    icon: "/mascot-panda.png",
  },
};

export const viewport: Viewport = {
  themeColor: "#0f172a",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className="min-h-screen font-sans bg-[#fdf8f5] text-primary antialiased selection:bg-orange-100 selection:text-orange-900">
        <SmoothScrollProvider>{children}</SmoothScrollProvider>
      </body>
    </html>
  );
}
