import { StickyHeader } from "@/components/landing/sticky-header";
import { PricingHeader } from "@/components/pricing/pricing-header";
import { PricingTiers } from "@/components/pricing/pricing-tiers";
import { PricingMatrix } from "@/components/pricing/pricing-matrix";
import { PricingFAQ } from "@/components/pricing/pricing-faq";
import { Footer } from "@/components/landing/footer";

export const metadata = {
  title: "Pricing | ResearchSathi",
  description:
    "100% Free Forever for Individual Researchers. Transparent campus-wide and departmental institutional licensing.",
};

export default function PricingPage() {
  return (
    <div className="min-h-screen bg-[#D9C9A5] text-[#141413] flex flex-col font-sans">
      {/* Sticky Header */}
      <StickyHeader />

      <main className="flex-1 pb-16">
        {/* Pricing Hero */}
        <PricingHeader />

        {/* Side-by-side Pricing Tiers */}
        <PricingTiers />

        {/* Feature Comparison Matrix */}
        <PricingMatrix />

        {/* Researcher FAQs */}
        <PricingFAQ />
      </main>

      {/* Footer */}
      <Footer />
    </div>
  );
}
