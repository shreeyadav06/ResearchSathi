"use client";

import { useState } from "react";
import { ChevronDown } from "lucide-react";

interface FAQItem {
  question: string;
  answer: string;
}

const FAQS: FAQItem[] = [
  {
    question: "Is ResearchRabbit really completely free for individual researchers?",
    answer:
      "Yes! All core research discovery features—unlimited searches, interactive Cytoscape citation networks, timeline views, personalized recommendations, and Zotero synchronization—remain 100% free forever for individual scholars, professors, clinicians, and graduate students.",
  },
  {
    question: "How does ResearchRabbit sustain itself without charging researchers?",
    answer:
      "We provide enterprise and campus-wide licensing to university libraries, departmental research groups, and commercial R&D laboratories. These institutions pay for centralized SSO governance, campus impact analytics, and dedicated integration with internal repository archives.",
  },
  {
    question: "Can I export my collections to my reference manager?",
    answer:
      "Absolutely. You can connect your Zotero API key for seamless two-way synchronization, or export any collection at any time into standard BibTeX (.bib), RIS (EndNote/Mendeley compatible), or CSV formats.",
  },
  {
    question: "How do institutional and library licenses work?",
    answer:
      "Institutions license ResearchRabbit for their entire faculty, postdoc, and student body. We configure automatic domain/IP range authorization or SAML 2.0 / Okta SSO, provide librarian training workshops, and surface anonymized departmental literature review trend dashboards.",
  },
  {
    question: "What happens to my collections if I graduate or change universities?",
    answer:
      "Your research library belongs to you permanently. Your personal account, collections, custom tags, and attached markdown notes remain intact and accessible wherever your academic journey takes you.",
  },
];

export function PricingFAQ() {
  const [openIndices, setOpenIndices] = useState<number[]>([0]);

  const toggleIndex = (idx: number) => {
    setOpenIndices((prev) =>
      prev.includes(idx) ? prev.filter((i) => i !== idx) : [...prev, idx]
    );
  };

  return (
    <div id="faq" className="max-w-4xl mx-auto px-4 sm:px-6 my-20">
      <div className="text-center mb-10">
        <h2 className="text-2xl sm:text-3xl font-extrabold text-gray-950">
          Frequently Asked Questions
        </h2>
        <p className="mt-2 text-xs sm:text-sm text-gray-600">
          Have questions about our pricing model? Here is everything you need to know.
        </p>
      </div>

      <div className="space-y-3">
        {FAQS.map((faq, idx) => {
          const isOpen = openIndices.includes(idx);
          return (
            <div
              key={idx}
              className="bg-white rounded-2xl border border-gray-200 overflow-hidden transition-all shadow-sm"
            >
              <button
                type="button"
                onClick={() => toggleIndex(idx)}
                aria-expanded={isOpen}
                className="w-full py-4 px-6 text-left flex items-center justify-between gap-4 hover:bg-gray-50/50 transition-colors"
              >
                <span className="text-sm font-bold text-gray-950">{faq.question}</span>
                <ChevronDown
                  className={`w-4 h-4 text-gray-500 transition-transform duration-200 shrink-0 ${
                    isOpen ? "rotate-180" : ""
                  }`}
                />
              </button>

              {isOpen && (
                <div className="px-6 pb-5 text-xs sm:text-sm text-gray-600 leading-relaxed border-t border-gray-100 pt-3">
                  {faq.answer}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
