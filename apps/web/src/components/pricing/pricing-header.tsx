import { Sparkles } from "lucide-react";

export function PricingHeader() {
  return (
    <div className="pt-16 pb-12 px-4 sm:px-6 max-w-4xl mx-auto text-center flex flex-col items-center">
      <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-semibold uppercase tracking-wider mb-6 shadow-sm">
        <Sparkles className="w-3.5 h-3.5 text-emerald-600" />
        Transparent Academic Pricing
      </div>
      <h1 className="text-4xl sm:text-5xl font-extrabold tracking-tight text-gray-950 max-w-2xl">
        Free Forever for Researchers
      </h1>
      <p className="mt-4 text-base sm:text-lg text-gray-600 max-w-xl leading-relaxed">
        We believe scholarly exploration should never be gatekept behind expensive paywalls. All
        core discovery features are 100% free for individual scholars.
      </p>
    </div>
  );
}
