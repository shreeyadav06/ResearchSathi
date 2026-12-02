import type { Metadata, Viewport } from "next";
import { Plus_Jakarta_Sans, JetBrains_Mono } from "next/font/google";
import "./globals.css";
import { SmoothScrollProvider } from "@/components/common/SmoothScrollProvider";
import DotGrid from "@/components/common/DotGrid";
import { FloatingMascotWidget } from "@/components/mascot/FloatingMascotWidget";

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
    "Cross-lingual academic discovery, PDF matrix synthesis, citation graph exploration, and split-screen Overleaf TeX writing workspace.",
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
    images: [{ url: "/icons/icon-512.png", width: 512, height: 512, alt: "ResearchSathi" }],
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
    icon: [
      { url: "/favicon.svg", type: "image/svg+xml" },
      { url: "/icons/favicon-32.png", sizes: "32x32", type: "image/png" },
      { url: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
    ],
    apple: [{ url: "/icons/apple-touch-icon-180.png", sizes: "180x180", type: "image/png" }],
  },
};

export const viewport: Viewport = {
  themeColor: "#EEE4D1",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" data-theme="neo-brutalism">
      <body className={`min-h-screen font-sans antialiased ${plusJakartaSans.variable} ${jetbrainsMono.variable}`}>
        <div
          className="fixed inset-0 z-0 pointer-events-none bg-[#FFFFFF]"
          aria-hidden="true"
        >
          <DotGrid
            baseColor="#CFCED0"
            activeColor="#8C8A85"
            shape="circle"
            dotSize={2.5}
            gap={18}
            proximity={140}
            strength={0.5}
            bounce={0.3}
            tension={0.4}
            returnDuration={1.4}
            shockRadius={320}
            shockStrength={5}
            swell={0.4}
            stretch={0.2}
            glow={0.05}
            opacity={0.75}
            fade={0}
            intro={true}
          />
        </div>
        <div className="relative z-[1] min-h-screen">
          <SmoothScrollProvider>{children}</SmoothScrollProvider>
        </div>
        <FloatingMascotWidget />
      </body>
    </html>
  );
}
