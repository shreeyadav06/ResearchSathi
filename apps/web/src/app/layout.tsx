import type { Metadata, Viewport } from "next";
import { Plus_Jakarta_Sans, JetBrains_Mono } from "next/font/google";
import "./globals.css";
import { SmoothScrollProvider } from "@/components/common/SmoothScrollProvider";

const plusJakartaSans = Plus_Jakarta_Sans({
  subsets: ["latin"],
  variable: "--font-plus-jakarta-sans",
  display: "swap",
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ["latin"],
  variable: "--font-jetbrains-mono",
  display: "swap",
});

const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000";

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  title: "ResearchSathi | Multilingual Academic Research Assistant & Synthesis Engine",
  description:
    "Cross-lingual academic discovery, PDF matrix synthesis, citation graph exploration, and split-screen Overleaf TeX Live writing workspace.",
  alternates: {
    canonical: "/",
  },
  robots: {
    index: true,
    follow: true,
  },
  openGraph: {
    title: "ResearchSathi | Multilingual Academic Research Assistant",
    description:
      "Cross-lingual academic discovery, literature synthesis, and split-screen Overleaf LaTeX studio.",
    url: "/",
    siteName: "ResearchSathi",
    type: "website",
    images: [{ url: "/mascot-panda.png", width: 512, height: 512, alt: "ResearchSathi" }],
  },
  twitter: {
    card: "summary",
    title: "ResearchSathi | Multilingual Academic Research Assistant",
    description:
      "Cross-lingual academic discovery, literature synthesis, and split-screen Overleaf LaTeX studio.",
  },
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
      <body className={`min-h-screen font-sans bg-white text-primary antialiased selection:bg-teal-100 selection:text-teal-900 ${plusJakartaSans.variable} ${jetbrainsMono.variable}`}>
        <SmoothScrollProvider>{children}</SmoothScrollProvider>
      </body>
    </html>
  );
}
