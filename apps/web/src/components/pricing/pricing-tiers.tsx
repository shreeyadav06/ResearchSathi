import Link from "next/link";
import { Check, ArrowRight, ShieldCheck, Zap } from "lucide-react";

export function PricingTiers() {
  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 grid grid-cols-1 md:grid-cols-2 gap-8 items-stretch">
      {/* Free Researcher Tier */}
      <div className="nb-card bg-[#EEE4D1] p-8 flex flex-col justify-between relative">
        <div>
          <div className="flex items-center justify-between gap-2 mb-4">
            <span className="px-3 py-1 border-2 border-[#141413] bg-[#FFFFFF] text-[#141413] text-xs font-extrabold uppercase tracking-wider">
              100% Free • Researcher Tier
            </span>
          </div>

          <h2 className="text-2xl font-extrabold text-[#141413]">Free Researcher</h2>
          <p className="mt-2 text-xs sm:text-sm font-medium text-[#47453F]">
            For individual graduate students, postdocs, professors, and independent scholars.
          </p>

          <div className="mt-6 flex items-baseline gap-2">
            <span className="text-4xl sm:text-5xl font-extrabold text-[#141413]">$0</span>
            <span className="text-sm font-bold text-[#47453F]">/ forever</span>
          </div>

          <ul className="mt-8 space-y-3.5 text-xs sm:text-sm text-gray-700">
            <li className="flex items-start gap-2.5">
              <Check className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
              <span>Unlimited searches across 320M+ open papers</span>
            </li>
            <li className="flex items-start gap-2.5">
              <Check className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
              <span>Interactive Cytoscape citation networks & timeline views</span>
            </li>
            <li className="flex items-start gap-2.5">
              <Check className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
              <span>Two-way Zotero reference library synchronization</span>
            </li>
            <li className="flex items-start gap-2.5">
              <Check className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
              <span>Personalized literature recommendations & new paper alerts</span>
            </li>
            <li className="flex items-start gap-2.5">
              <Check className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
              <span>Recursive Similar, References, and Cited By sliding trays</span>
            </li>
            <li className="flex items-start gap-2.5">
              <Check className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
              <span>BibTeX (.bib), RIS, and CSV citation export</span>
            </li>
            <li className="flex items-start gap-2.5">
              <Check className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
              <span>Personal markdown research notes & collections</span>
            </li>
          </ul>
        </div>

        <div className="mt-10 pt-6 border-t-2 border-[#141413]/20">
          <Link
            href="/signup"
            className="nb-btn nb-btn-primary w-full py-3 px-6 text-xs sm:text-sm"
          >
            Sign Up Free Forever
          </Link>
          <p className="text-center text-[11px] font-semibold text-[#47453F] mt-2">
            No credit card required • Instant setup
          </p>
        </div>
      </div>

      {/* Institutional & Lab Tier */}
      <div className="nb-card bg-[#EEE4D1] p-8 flex flex-col justify-between relative">
        <div className="absolute -top-3.5 right-8 bg-[#C4452D] text-[#FFFFFF] border-2 border-[#141413] px-3 py-1 text-[11px] font-extrabold uppercase tracking-wider shadow-[2px_2px_0_#141413] flex items-center gap-1">
          <Zap className="w-3 h-3" />
          Universities & Labs
        </div>

        <div>
          <div className="flex items-center justify-between gap-2 mb-4">
            <span className="px-3 py-1 border-2 border-[#141413] bg-[#FFFFFF] text-[#141413] text-xs font-extrabold uppercase tracking-wider">
              Institutional Licensing
            </span>
          </div>

          <h2 className="text-2xl font-extrabold text-[#141413]">Campus & Lab Teams</h2>
          <p className="mt-2 text-xs sm:text-sm font-medium text-[#47453F]">
            For university libraries, departmental research groups, and enterprise R&D teams.
          </p>

          <div className="mt-6 flex items-baseline gap-2">
            <span className="text-4xl sm:text-5xl font-extrabold text-[#141413]">Custom</span>
            <span className="text-sm font-bold text-[#47453F]">/ annual licensing</span>
          </div>

          <ul className="mt-8 space-y-3.5 text-xs sm:text-sm text-gray-700">
            <li className="flex items-start gap-2.5 font-semibold text-black">
              <ShieldCheck className="w-4 h-4 text-black shrink-0 mt-0.5" />
              <span>Everything in Free Researcher Tier, plus:</span>
            </li>
            <li className="flex items-start gap-2.5">
              <Check className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
              <span>Campus-wide SAML 2.0 / Okta / Azure AD Single Sign-On (SSO)</span>
            </li>
            <li className="flex items-start gap-2.5">
              <Check className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
              <span>Automated domain & IP range student/faculty auto-provisioning</span>
            </li>
            <li className="flex items-start gap-2.5">
              <Check className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
              <span>Institutional impact & literature trend analytics dashboard</span>
            </li>
            <li className="flex items-start gap-2.5">
              <Check className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
              <span>Custom connectors for internal repositories (DSpace, EPrints)</span>
            </li>
            <li className="flex items-start gap-2.5">
              <Check className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
              <span>Dedicated librarian training sessions & onboarding workshops</span>
            </li>
            <li className="flex items-start gap-2.5">
              <Check className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
              <span>24/7 Enterprise SLA & dedicated account manager</span>
            </li>
          </ul>
        </div>

        <div className="mt-10 pt-6 border-t-2 border-[#141413]/20">
          <a
            href="mailto:institutions@researchsathi.org?subject=Institutional%20Inquiry%20for%20ResearchSathi"
            className="nb-btn w-full py-3 px-6 text-xs sm:text-sm"
          >
            Request Institutional Demo <ArrowRight className="w-4 h-4" />
          </a>
          <p className="text-center text-[11px] font-semibold text-[#47453F] mt-2">
            Custom invoicing, FERPA & GDPR compliant
          </p>
        </div>
      </div>
    </div>
  );
}
