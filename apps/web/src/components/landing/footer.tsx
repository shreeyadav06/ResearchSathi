import Link from "next/link";
import { PandaMascot } from "@/components/common/PandaMascot";
import { Github, Twitter, Linkedin, ExternalLink } from "lucide-react";

export function Footer() {
  return (
    <footer className="bg-[#111111] text-gray-300 border-t border-gray-800 py-16 px-4 sm:px-6 lg:px-8">
      <div className="max-w-6xl mx-auto grid grid-cols-1 md:grid-cols-12 gap-10">
        {/* Brand Column (Span 4) */}
        <div className="md:col-span-4 flex flex-col gap-4">
          <Link href="/" className="flex items-center gap-2.5 text-white">
            <div className="w-8 h-8 rounded-lg bg-[#e2f3ea] flex items-center justify-center p-0.5 overflow-hidden">
              <PandaMascot size={28} withHole={false} interactive={true} />
            </div>
            <span className="text-base font-extrabold tracking-tight">ResearchSathi</span>
          </Link>
          <p className="text-xs text-gray-400 leading-relaxed max-w-sm">
            Re-imagining academic research discovery through interactive literature graphs,
            citation networks, and personalized recommendations.
          </p>
          <div className="flex items-center gap-3 text-gray-400 pt-2">
            <a
              href="https://twitter.com"
              target="_blank"
              rel="noopener noreferrer"
              aria-label="Twitter"
              className="p-1.5 rounded-lg hover:bg-white/10 hover:text-white transition-colors"
            >
              <Twitter className="w-4 h-4" />
            </a>
            <a
              href="https://github.com"
              target="_blank"
              rel="noopener noreferrer"
              aria-label="GitHub"
              className="p-1.5 rounded-lg hover:bg-white/10 hover:text-white transition-colors"
            >
              <Github className="w-4 h-4" />
            </a>
            <a
              href="https://linkedin.com"
              target="_blank"
              rel="noopener noreferrer"
              aria-label="LinkedIn"
              className="p-1.5 rounded-lg hover:bg-white/10 hover:text-white transition-colors"
            >
              <Linkedin className="w-4 h-4" />
            </a>
          </div>
        </div>

        {/* Links Column 1: Product (Span 2) */}
        <div className="md:col-span-2 flex flex-col gap-3">
          <span className="text-xs font-bold uppercase tracking-wider text-white">Product</span>
          <Link href="/#features" className="text-xs text-gray-400 hover:text-white transition-colors">
            Citation Graphs
          </Link>
          <Link href="/#features" className="text-xs text-gray-400 hover:text-white transition-colors">
            Timeline View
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

      <div className="max-w-6xl mx-auto mt-12 pt-8 border-t border-gray-800/80 flex flex-col sm:flex-row items-center justify-between text-xs text-gray-500 gap-4">
        <div>
          © {new Date().getFullYear()} ResearchRabbit Clone. Independent academic discovery engine.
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
