import { SearchPreviewBar } from "./search-preview-bar";
import { Sparkles, Network, Users, BookMarked } from "lucide-react";

export function HeroSection() {
  return (
    <section className="relative pt-16 pb-20 px-4 sm:px-6 max-w-5xl mx-auto text-center flex flex-col items-center">
      {/* Free Forever Badge */}
      <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-semibold uppercase tracking-wider mb-6 shadow-sm">
        <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
        Free Forever for Researchers
      </div>

      {/* Curiosity Display Headline */}
      <h1 className="text-4xl sm:text-5xl md:text-6xl font-extrabold tracking-tight text-gray-950 max-w-4xl leading-[1.12]">
        Re-imagine research with an interactive{" "}
        <span className="relative inline-block px-2 text-black">
          <span className="relative z-10">rabbit hole</span>
          <span
            className="absolute inset-0 bg-turq-50 -rotate-1 rounded-lg z-0"
            aria-hidden="true"
          />
        </span>
      </h1>

      {/* Subtitle */}
      <p className="mt-6 text-base sm:text-lg text-gray-600 max-w-2xl leading-relaxed mx-auto">
        Jump from what you know to what you need to know. Visual citation networks, author
        collaborations, and personalized literature alerts across 320M+ academic papers.
      </p>

      {/* Interactive Search Bar Preview */}
      <SearchPreviewBar />

      {/* Social Proof Metric Bar */}
      <div className="flex flex-wrap items-center justify-center gap-6 sm:gap-10 mt-12 pt-8 border-t border-gray-200/60 text-xs text-gray-500">
        <div className="flex items-center gap-2">
          <BookMarked className="w-4 h-4 text-gray-700" />
          <span>
            <strong className="text-gray-950 font-bold">320M+</strong> Papers Indexed
          </span>
        </div>
        <div className="flex items-center gap-2">
          <Users className="w-4 h-4 text-gray-700" />
          <span>
            <strong className="text-gray-950 font-bold">1,000,000+</strong> Researchers
          </span>
        </div>
        <div className="flex items-center gap-2">
          <Network className="w-4 h-4 text-gray-700" />
          <span>
            <strong className="text-gray-950 font-bold">Force-Directed</strong> Citation Maps
          </span>
        </div>
        <div className="flex items-center gap-2">
          <Sparkles className="w-4 h-4 text-emerald-600" />
          <span>
            <strong className="text-emerald-700 font-bold">100% Free</strong> for Academics
          </span>
        </div>
      </div>
    </section>
  );
}
