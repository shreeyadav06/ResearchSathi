import { Building2, GraduationCap, Award } from "lucide-react";

const UNIVERSITIES = [
  "Harvard University",
  "Stanford University",
  "Massachusetts Institute of Technology (MIT)",
  "University of Oxford",
  "University of Cambridge",
  "Cornell University",
  "UC Berkeley",
  "Technical University of Munich (TUM)",
  "Seoul National University",
  "ETH Zürich",
  "Monash University",
  "University of Tokyo",
];

export function TrustStrip() {
  return (
    <section className="py-16 bg-[#fafaf9] border-t border-b border-gray-200/80 overflow-hidden">
      <div className="max-w-6xl mx-auto px-4 sm:px-6">
        <p className="text-center text-xs font-bold uppercase tracking-widest text-gray-400 mb-8">
          Trusted by researchers at over 1,000+ universities and research labs worldwide
        </p>

        {/* Continuous Marquee Carousel */}
        <div className="relative w-full overflow-hidden mask-fade-edges py-2">
          <div className="animate-marquee flex items-center gap-8 whitespace-nowrap">
            {/* First sequence */}
            {UNIVERSITIES.map((uni, idx) => (
              <div
                key={`uni-1-${idx}`}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-white border border-gray-200 shadow-sm text-xs font-bold text-gray-700 tracking-tight"
              >
                <GraduationCap className="w-3.5 h-3.5 text-gray-400" />
                {uni}
              </div>
            ))}
            {/* Duplicated sequence for infinite loop */}
            {UNIVERSITIES.map((uni, idx) => (
              <div
                key={`uni-2-${idx}`}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-white border border-gray-200 shadow-sm text-xs font-bold text-gray-700 tracking-tight"
              >
                <GraduationCap className="w-3.5 h-3.5 text-gray-400" />
                {uni}
              </div>
            ))}
          </div>
        </div>

        {/* 3-Card Milestone Stats */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mt-12 pt-8 border-t border-gray-200/60 text-center">
          <div className="p-4 bg-white rounded-2xl border border-gray-100 shadow-sm">
            <Building2 className="w-5 h-5 text-gray-400 mx-auto mb-2" />
            <div className="text-2xl sm:text-3xl font-extrabold text-gray-950">1,000,000+</div>
            <div className="text-xs text-gray-500 font-medium mt-1">
              Active researchers & graduate scholars
            </div>
          </div>

          <div className="p-4 bg-white rounded-2xl border border-gray-100 shadow-sm">
            <Award className="w-5 h-5 text-gray-400 mx-auto mb-2" />
            <div className="text-2xl sm:text-3xl font-extrabold text-gray-950">320,000,000+</div>
            <div className="text-xs text-gray-500 font-medium mt-1">
              Scholarly publications indexed via OpenAlex
            </div>
          </div>

          <div className="p-4 bg-white rounded-2xl border border-gray-100 shadow-sm">
            <GraduationCap className="w-5 h-5 text-emerald-600 mx-auto mb-2" />
            <div className="text-2xl sm:text-3xl font-extrabold text-emerald-700">$0 / Forever</div>
            <div className="text-xs text-gray-500 font-medium mt-1">
              Committed to free discovery for all academics
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
