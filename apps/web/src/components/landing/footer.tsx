import Link from "next/link";
import { PandaMascot } from "@/components/common/PandaMascot";
import { ExternalLink } from "lucide-react";

function TwitterIcon({ className }: { className?: string }) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
    >
      <path d="M22 4s-.7 2.1-2 3.4c1.6 10-9.4 17.3-18 11.6 2.2.1 4.4-.6 6-2C3 15.5.5 9.6 3 5c2.2 2.6 5.6 4.1 9 4-.9-4.2 4-6.6 7-3.8 1.1 0 3-1.2 3-1.2z" />
    </svg>
  );
}

function GithubIcon({ className }: { className?: string }) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
    >
      <path d="M15 22v-4a4.8 4.8 0 0 0-1-3.5c3 0 6-2 6-5.5.08-1.25-.27-2.48-1-3.5.28-1.15.28-2.35 0-3.5 0 0-1 0-3 1.5-2.64-.5-5.36-.5-8 0C6 2 5 2 5 2c-.3 1.15-.3 2.35 0 3.5A5.403 5.403 0 0 0 4 9c0 3.5 3 5.5 6 5.5-.39.49-.68 1.05-.85 1.65-.17.6-.22 1.23-.15 1.85v4" />
      <path d="M9 18c-4.51 2-5-2-7-2" />
    </svg>
  );
}

function LinkedinIcon({ className }: { className?: string }) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
    >
      <path d="M16 8a6 6 0 0 1 6 6v7h-4v-7a2 2 0 0 0-2-2 2 2 0 0 0-2 2v7h-4v-7a6 6 0 0 1 6-6z" />
      <rect width="4" height="12" x="2" y="9" />
      <circle cx="4" cy="4" r="2" />
    </svg>
  );
}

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
              <TwitterIcon className="w-4 h-4" />
            </a>
            <a
              href="https://github.com/shreeyadav06/ResearchSathi"
              target="_blank"
              rel="noopener noreferrer"
              aria-label="GitHub"
              className="nb-icon-btn p-1.5"
            >
              <GithubIcon className="w-4 h-4" />
            </a>
            <a
              href="https://linkedin.com"
              target="_blank"
              rel="noopener noreferrer"
              aria-label="LinkedIn"
              className="nb-icon-btn p-1.5"
            >
              <LinkedinIcon className="w-4 h-4" />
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
