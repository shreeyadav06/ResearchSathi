import {
  Share2,
  Sparkles,
  RefreshCw,
  Layers,
  Calendar,
  CheckCircle2,
  FileCode,
  FolderTree,
} from "lucide-react";

export function BentoGrid() {
  return (
    <section id="features" className="py-16 px-4 sm:px-6 max-w-6xl mx-auto">
      <div className="text-center max-w-2xl mx-auto mb-12">
        <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-turq-25 border border-turq-50 text-teal-900 text-xs font-semibold mb-3">
          <Sparkles className="w-3.5 h-3.5 text-teal-700" />
          The Rabbit Hole Experience
        </div>
        <h2 className="text-3xl sm:text-4xl font-extrabold tracking-tight text-gray-950">
          Everything you need to master your literature review
        </h2>
        <p className="mt-3 text-sm sm:text-base text-gray-600">
          Traditional literature searches leave you stranded with 50 browser tabs. ResearchRabbit
          unifies graph visualization, recommendations, and reference management.
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-12 gap-6">
        {/* Card 1: Interactive Citation Network Maps (Span 7) */}
        <div className="md:col-span-7 bg-white rounded-3xl p-6 sm:p-8 border border-gray-200 shadow-rr-s hover:shadow-rr-m transition-all flex flex-col justify-between overflow-hidden relative group">
          <div>
            <div className="flex items-center gap-2 mb-4">
              <span className="px-2.5 py-1 rounded-full bg-turq-50 text-teal-900 text-xs font-bold tracking-tight">
                Graph & Timeline Views
              </span>
              <span className="text-xs text-gray-400">Interactive Canvas</span>
            </div>
            <h3 className="text-xl sm:text-2xl font-bold text-gray-950 mb-2">
              Visual Literature Exploration
            </h3>
            <p className="text-xs sm:text-sm text-gray-600 leading-relaxed max-w-md">
              Don&apos;t get lost in linear paper lists. ResearchRabbit maps papers onto dynamic
              citation graphs and chronological timelines so you instantly see foundational works
              and emerging trends.
            </p>
          </div>

          {/* Graphical Mockup: Cytoscape Nodes & Edges */}
          <div className="mt-6 bg-[#fafaf9] rounded-2xl p-5 border border-gray-100 relative min-h-[180px] flex items-center justify-center overflow-hidden">
            {/* Timeline Axis Line */}
            <div className="absolute left-6 right-6 top-1/2 h-[1px] bg-gray-200 dashed" />

            {/* Central Seed Node */}
            <div className="z-10 bg-primary text-white text-[11px] font-bold px-3 py-1.5 rounded-full shadow-md border-2 border-white flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-turq" />
              Seed: Vaswani et al. (2017)
            </div>

            {/* Orbiting / Connected Nodes */}
            <div className="absolute top-4 left-10 z-10 bg-white border border-turq text-teal-950 text-[10px] font-semibold px-2.5 py-1 rounded-full shadow-sm flex items-center gap-1">
              <span className="w-1.5 h-1.5 rounded-full bg-green" />
              BERT (2018)
            </div>

            <div className="absolute bottom-5 left-16 z-10 bg-white border border-lavender text-indigo-950 text-[10px] font-semibold px-2.5 py-1 rounded-full shadow-sm flex items-center gap-1">
              <span className="w-1.5 h-1.5 rounded-full bg-lavender" />
              GPT-3 (2020)
            </div>

            <div className="absolute top-6 right-10 z-10 bg-white border border-peach text-orange-950 text-[10px] font-semibold px-2.5 py-1 rounded-full shadow-sm flex items-center gap-1">
              <span className="w-1.5 h-1.5 rounded-full bg-peach" />
              T5 (2019)
            </div>

            <div className="absolute bottom-4 right-12 z-10 bg-white border border-gray-300 text-gray-700 text-[10px] font-semibold px-2.5 py-1 rounded-full shadow-sm">
              RoBERTa (2019)
            </div>

            {/* Mode Toggle Chip */}
            <div className="absolute top-2 right-2 bg-white/90 backdrop-blur-sm border border-gray-200 rounded-lg px-2 py-0.5 text-[10px] text-gray-500 font-medium flex items-center gap-1">
              <Calendar className="w-3 h-3 text-gray-400" />
              Chronological 2017–2026
            </div>
          </div>
        </div>

        {/* Card 2: Personalized Recommendations (Span 5) */}
        <div className="md:col-span-5 bg-white rounded-3xl p-6 sm:p-8 border border-gray-200 shadow-rr-s hover:shadow-rr-m transition-all flex flex-col justify-between">
          <div>
            <div className="flex items-center gap-2 mb-4">
              <span className="px-2.5 py-1 rounded-full bg-green-50 text-emerald-900 text-xs font-bold tracking-tight">
                Algorithmic Radar
              </span>
              <span className="text-xs text-gray-400">Continuous AI</span>
            </div>
            <h3 className="text-xl sm:text-2xl font-bold text-gray-950 mb-2">
              Follow Your Curiosity
            </h3>
            <p className="text-xs sm:text-sm text-gray-600 leading-relaxed">
              Seed searches with papers you love. The algorithm constantly refines recommendations
              and surfaces newly published breakthroughs tailored to your collections.
            </p>
          </div>

          {/* Recommendation Stack Card */}
          <div className="mt-6 space-y-2">
            <div className="bg-[#fafaf9] rounded-xl p-3 border border-gray-100 flex items-center justify-between">
              <div className="flex flex-col">
                <span className="text-[11px] font-semibold text-gray-500">He et al., 2016</span>
                <span className="text-xs font-bold text-gray-900 line-clamp-1">
                  Deep Residual Learning
                </span>
              </div>
              <span className="text-[10px] font-bold bg-green-50 text-emerald-800 px-2 py-0.5 rounded-full border border-green-50">
                98% Match
              </span>
            </div>

            <div className="bg-[#fafaf9] rounded-xl p-3 border border-gray-100 flex items-center justify-between">
              <div className="flex flex-col">
                <span className="text-[11px] font-semibold text-gray-500">Jumper et al., 2021</span>
                <span className="text-xs font-bold text-gray-900 line-clamp-1">
                  Accurate protein structure prediction
                </span>
              </div>
              <span className="text-[10px] font-bold bg-turq-50 text-teal-800 px-2 py-0.5 rounded-full border border-turq-50">
                94% Match
              </span>
            </div>
          </div>
        </div>

        {/* Card 3: Two-Way Zotero Sync (Span 5) */}
        <div className="md:col-span-5 bg-white rounded-3xl p-6 sm:p-8 border border-gray-200 shadow-rr-s hover:shadow-rr-m transition-all flex flex-col justify-between">
          <div>
            <div className="flex items-center gap-2 mb-4">
              <span className="px-2.5 py-1 rounded-full bg-lavender-50 text-indigo-900 text-xs font-bold tracking-tight">
                Two-Way Sync
              </span>
              <span className="text-xs text-gray-400">Reference Managers</span>
            </div>
            <h3 className="text-xl sm:text-2xl font-bold text-gray-950 mb-2">
              Seamless Zotero Integration
            </h3>
            <p className="text-xs sm:text-sm text-gray-600 leading-relaxed">
              Connect your Zotero library in one click. Collections, tags, and new discoveries
              synchronize in both directions. Export BibTeX, RIS, or CSV instantly.
            </p>
          </div>

          <div className="mt-6 bg-[#fafaf9] rounded-xl p-4 border border-gray-100 flex flex-col gap-2.5">
            <div className="flex items-center justify-between text-xs">
              <div className="flex items-center gap-2">
                <FolderTree className="w-4 h-4 text-indigo-600" />
                <span className="font-semibold text-gray-800">My Zotero Library</span>
              </div>
              <span className="text-[10px] font-bold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-full flex items-center gap-1">
                <CheckCircle2 className="w-3 h-3" />
                Synced
              </span>
            </div>
            <div className="flex items-center gap-2 pt-2 border-t border-gray-200/60">
              <span className="text-[10px] font-medium bg-white px-2 py-1 rounded border border-gray-200 flex items-center gap-1 text-gray-600">
                <FileCode className="w-3 h-3 text-gray-400" /> .bib export
              </span>
              <span className="text-[10px] font-medium bg-white px-2 py-1 rounded border border-gray-200 flex items-center gap-1 text-gray-600">
                <Layers className="w-3 h-3 text-gray-400" /> RIS citation
              </span>
              <span className="text-[10px] font-medium bg-white px-2 py-1 rounded border border-gray-200 flex items-center gap-1 text-gray-600">
                <RefreshCw className="w-3 h-3 text-gray-400" /> Auto-sync
              </span>
            </div>
          </div>
        </div>

        {/* Card 4: Recursive Deep Dive Trays (Span 7) */}
        <div className="md:col-span-7 bg-white rounded-3xl p-6 sm:p-8 border border-gray-200 shadow-rr-s hover:shadow-rr-m transition-all flex flex-col justify-between">
          <div>
            <div className="flex items-center gap-2 mb-4">
              <span className="px-2.5 py-1 rounded-full bg-peach-50 text-orange-950 text-xs font-bold tracking-tight">
                Recursive Exploration
              </span>
              <span className="text-xs text-gray-400">Multi-Pane Sliding Trays</span>
            </div>
            <h3 className="text-xl sm:text-2xl font-bold text-gray-950 mb-2">
              Deep Dive Without Context Loss
            </h3>
            <p className="text-xs sm:text-sm text-gray-600 leading-relaxed max-w-md">
              Traverse deeply through references, citations, and co-authors without closing your
              previous results. ResearchRabbit stacks exploratory panels horizontally like index cards.
            </p>
          </div>

          {/* Tray Buttons Mockup */}
          <div className="mt-6 bg-[#201d1d] text-white rounded-2xl p-4 shadow-sm flex flex-wrap items-center justify-between gap-3">
            <span className="text-xs font-semibold text-gray-300">
              Dive Deeper on Selected Paper:
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                className="px-3 py-1 text-xs font-semibold rounded-lg bg-white/10 hover:bg-white/20 text-white transition-colors flex items-center gap-1.5"
              >
                <Share2 className="w-3 h-3 text-turq" />
                Similar (1.4k)
              </button>
              <button
                type="button"
                className="px-3 py-1 text-xs font-semibold rounded-lg bg-white/10 hover:bg-white/20 text-white transition-colors"
              >
                Refs (42)
              </button>
              <button
                type="button"
                className="px-3 py-1 text-xs font-semibold rounded-lg bg-white/10 hover:bg-white/20 text-white transition-colors"
              >
                Cited By (112k)
              </button>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
