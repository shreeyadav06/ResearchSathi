import Link from "next/link";
import { AnnouncementBanner } from "@/components/landing/announcement-banner";
import { StickyHeader } from "@/components/landing/sticky-header";
import { HeroSection } from "@/components/landing/hero-section";
import { BentoGrid } from "@/components/landing/bento-grid";
import { TrustStrip } from "@/components/landing/trust-strip";
import { Testimonials } from "@/components/landing/testimonials";
import { Footer } from "@/components/landing/footer";
import { ArrowRight, Sparkles } from "lucide-react";

export default function HomePage() {
  return (
    <div className="min-h-screen bg-[#fafaf9] text-primary flex flex-col font-sans">
      {/* Top Banner */}
      <AnnouncementBanner />

      {/* Sticky Navigation Header */}
      <StickyHeader />

      {/* Main Content Sections */}
      <main className="flex-1">
        {/* Hero Section with Interactive Search Preview */}
        <HeroSection />

        {/* Bento Grid Feature Showcase */}
        <BentoGrid />

        {/* Academic Institution Trust Strip */}
        <TrustStrip />

        {/* Verified Researcher Testimonials */}
        <Testimonials />

        {/* Bottom CTA Banner */}
        <section className="py-20 px-4 sm:px-6 bg-white border-t border-gray-200">
          <div className="max-w-4xl mx-auto text-center flex flex-col items-center">
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-50 text-emerald-800 text-xs font-semibold mb-4">
              <Sparkles className="w-3.5 h-3.5 text-emerald-600" />
              Start in Seconds • No Credit Card Required
            </div>
            <h2 className="text-3xl sm:text-5xl font-extrabold tracking-tight text-gray-950 max-w-2xl">
              Ready to jump into your literature review?
            </h2>
            <p className="mt-4 text-base sm:text-lg text-gray-600 max-w-xl">
              Join over 1,000,000 researchers discovering, organizing, and synthesizing academic
              literature with ResearchRabbit.
            </p>
            <div className="mt-8 flex flex-col sm:flex-row items-center gap-4">
              <Link
                href="/signup"
                className="w-full sm:w-auto px-8 py-3.5 text-sm font-bold text-white bg-black hover:bg-gray-800 rounded-full shadow-rr-s hover:shadow-rr-m transition-all inline-flex items-center justify-center gap-2"
              >
                Sign Up Free Forever <ArrowRight className="w-4 h-4" />
              </Link>
              <Link
                href="/pricing"
                className="w-full sm:w-auto px-8 py-3.5 text-sm font-semibold text-gray-800 border border-gray-300 rounded-full hover:bg-gray-50 transition-colors"
              >
                View Institutional Pricing
              </Link>
            </div>
          </div>
        </section>
      </main>

      {/* Marketing Footer */}
      <Footer />
    </div>
  );
}
