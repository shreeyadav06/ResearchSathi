import Link from "next/link";
import { PandaMascot } from "@/components/common/PandaMascot";
import { Github, Twitter, Linkedin, ExternalLink } from "lucide-react";

export function Footer() {
  return (
    <footer className="bg-[#EEE4D1] text-[#2c2822] border-t-[3px] border-[#141413] py-14 px-4 sm:px-6 lg:px-8">
      <div className="max-w-6xl mx-auto grid grid-cols-1 md:grid-cols-12 gap-10">
        {/* Brand Column (Span 4) */}
        <div className="md:col-span-4 flex flex-col gap-4">
          <Link href="/" className="flex items-center gap-2.5 text-[#141413]">
            <PandaMascot size={30} variant="logo" interactive={true} decorative />
            <span className="text-base font-extrabold tracking-tight">ResearchSathi</span>
          </Link>
          <p className="text-xs text-[#2c2822] font-medium leading-relaxed max-w-sm">
            Academic discovery, reference PDF ingestion, and IEEEtran LaTeX authoring studio.
          </p>
          <div className="flex items-center gap-2 text-[#141413] pt-1">
            <a
              href="https://twitter.com"
              target="_blank"
              rel="noopener noreferrer"
              aria-label="Twitter"
              className="nb-icon-btn p-1.5"
            >
              <Twitter className="w-4 h-4" />
            </a>
            <a
              href="https://github.com/shreeyadav06/ResearchSathi"
              target="_blank"
              rel="noopener noreferrer"
              aria-label="GitHub"
              className="nb-icon-btn p-1.5"
            >
              <Github className="w-4 h-4" />
            </a>
            <a
              href="https://linkedin.com"
              target="_blank"
              rel="noopener noreferrer"
              aria-label="LinkedIn"
              className="nb-icon-btn p-1.5"
            >
              <Linkedin className="w-4 h-4" />
            </a>
          </div>
        </div>

        {/* Links Column 1: Product (Span 2) */}
        <div className="md:col-span-2 flex flex-col gap-2.5">
          <span className="text-xs font-extrabold uppercase tracking-wider text-[#141413]">Product</span>
          <Link href="/app" className="text-xs font-bold text-[#2c2822] hover:text-[#C4452D] transition-colors">
            Citation Graphs
          </Link>
          <Link href="/split-academic-workspace" className="text-xs font-bold text-[#2c2822] hover:text-[#C4452D] transition-colors">
            IEEEtran Studio
          </Link>
          <Link href="/pricing" className="text-xs text-gray-400 hover:text-white transition-colors">
            Pricing Plans
          </Link>
          <Link href="/signup" className="text-xs text-gray-400 hover:text-white transition-colors">
            Zotero Sync
          </Link>
        </div>

        {/* Links Column 2: Solutions (Span 2) */}
        <div className="md:col-span-2 flex flex-col gap-3">
          <span className="text-xs font-bold uppercase tracking-wider text-white">Solutions</span>
          <Link href="/signup" className="text-xs text-gray-400 hover:text-white transition-colors">
            For Researchers
          </Link>
          <Link href="/signup" className="text-xs text-gray-400 hover:text-white transition-colors">
            For Graduate Students
          </Link>
          <Link href="/pricing" className="text-xs text-gray-400 hover:text-white transition-colors">
            For Universities
          </Link>
          <Link href="/pricing" className="text-xs text-gray-400 hover:text-white transition-colors">
            Enterprise Labs
          </Link>
        </div>

        {/* Links Column 3: Data Sources (Span 2) */}
        <div className="md:col-span-2 flex flex-col gap-3">
          <span className="text-xs font-bold uppercase tracking-wider text-white">Sources</span>
          <a
            href="https://openalex.org"
            target="_blank"
            rel="noopener noreferrer"
            className="text-xs text-gray-400 hover:text-white transition-colors flex items-center gap-1"
          >
            OpenAlex <ExternalLink className="w-2.5 h-2.5" />
          </a>
          <a
            href="https://www.crossref.org"
            target="_blank"
            rel="noopener noreferrer"
            className="text-xs text-gray-400 hover:text-white transition-colors flex items-center gap-1"
          >
            Crossref <ExternalLink className="w-2.5 h-2.5" />
          </a>
          <a
            href="https://www.semanticscholar.org"
            target="_blank"
            rel="noopener noreferrer"
            className="text-xs text-gray-400 hover:text-white transition-colors flex items-center gap-1"
          >
            Semantic Scholar <ExternalLink className="w-2.5 h-2.5" />
          </a>
        </div>

        {/* Links Column 4: Legal & Auth (Span 2) */}
        <div className="md:col-span-2 flex flex-col gap-3">
          <span className="text-xs font-bold uppercase tracking-wider text-white">Account</span>
          <Link href="/login" className="text-xs text-gray-400 hover:text-white transition-colors">
            Log In
          </Link>
          <Link href="/signup" className="text-xs text-gray-400 hover:text-white transition-colors">
            Create Free Account
          </Link>
          <Link href="/pricing#faq" className="text-xs text-gray-400 hover:text-white transition-colors">
            Pricing FAQs
          </Link>
          <span className="text-xs text-gray-500">Privacy & Terms</span>
        </div>
      </div>

      <div className="max-w-6xl mx-auto mt-12 pt-8 border-t border-gray-800/80 flex flex-col sm:flex-row items-center justify-between text-xs text-gray-300 gap-4">
        <div>
          © {new Date().getFullYear()} ResearchSathi. Independent academic discovery engine.
        </div>
        <div className="flex items-center gap-4">
          <span>Free Forever for Researchers</span>
          <span>•</span>
          <span>Zero Telemetry Tracking</span>
        </div>
      </div>
    </footer>
  );
}
