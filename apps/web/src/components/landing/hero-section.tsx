import { SearchPreviewBar } from "./search-preview-bar";
import { Network, Users, BookMarked, Code2 } from "lucide-react";
import { PandaMascot } from "@/components/common/PandaMascot";

export function HeroSection() {
  return (
    <section className="relative pt-12 pb-20 px-4 sm:px-6 max-w-5xl mx-auto text-center flex flex-col items-center">
      {/* Interactive Panda Mascot Peeking Out */}
      <div className="flex flex-col items-center mb-3">
        <PandaMascot size={88} withHole={true} interactive={true} />
        <span className="text-[11px] font-semibold text-gray-500 mt-1">Meet your research copilot</span>
      </div>

      {/* Free Forever Badge */}
      <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-semibold uppercase tracking-wider mb-6 shadow-sm">
        <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
        Free Forever for Researchers & Students
      </div>

      {/* Curiosity Display Headline */}
      <h1 className="text-4xl sm:text-5xl md:text-6xl font-extrabold tracking-tight text-gray-950 max-w-4xl leading-[1.12]">
        Re-imagine research with an interactive{" "}
        <span className="relative inline-block px-2 text-black">
          <span className="relative z-10">knowledge graph</span>
          <span
            className="absolute inset-0 bg-[#e2f3ea] -rotate-1 rounded-lg z-0"
            aria-hidden="true"
          />
        </span>
      </h1>

      {/* Subtitle */}
      <p className="mt-6 text-base sm:text-lg text-gray-600 max-w-2xl leading-relaxed mx-auto">
        Jump from what you know to what you need to know. Visual citation networks, Overleaf LaTeX typesetting,
        and evidence-grounded literature synthesis across multilingual academic publications.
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
          <Code2 className="w-4 h-4 text-gray-700" />
          <span>
            <strong className="text-gray-950 font-bold">TeX Live</strong> Overleaf Parity
          </span>
        </div>
        <div className="flex items-center gap-2">
          <Network className="w-4 h-4 text-gray-700" />
          <span>
            <strong className="text-gray-950 font-bold">Force-Directed</strong> Citation Maps
          </span>
        </div>
        <div className="flex items-center gap-2">
          <Users className="w-4 h-4 text-emerald-600" />
          <span>
            <strong className="text-emerald-700 font-bold">100% Local & Free</strong> for Academics
          </span>
        </div>
      </div>
    </section>
  );
}
