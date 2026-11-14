import React, { Fragment } from "react";
import { Check, Minus } from "lucide-react";

interface MatrixRow {
  feature: string;
  free: string | boolean;
  institutional: string | boolean;
  note?: string;
}

interface MatrixCategory {
  category: string;
  rows: MatrixRow[];
}

const MATRIX_DATA: MatrixCategory[] = [
  {
    category: "Literature Discovery & Visualization",
    rows: [
      {
        feature: "Keyword, Title & DOI Search across 320M+ records",
        free: true,
        institutional: true,
      },
      {
        feature: "Interactive Cytoscape Citation Graphs",
        free: true,
        institutional: true,
      },
      {
        feature: "Chronological Timeline View (2000–present)",
        free: true,
        institutional: true,
      },
      {
        feature: "Recursive Sliding Explorer Trays (Similar, Refs, Cited By)",
        free: true,
        institutional: true,
      },
      {
        feature: "Co-Authorship Network Topology",
        free: true,
        institutional: true,
      },
      {
        feature: "Algorithmic Literature Radar & Recommendations",
        free: true,
        institutional: true,
      },
    ],
  },
  {
    category: "Collections & Note Taking",
    rows: [
      {
        feature: "Saved Collections & Subcollections",
        free: "Unlimited",
        institutional: "Unlimited",
      },
      {
        feature: "Markdown Research Notes attached to papers",
        free: true,
        institutional: true,
      },
      {
        feature: "Shareable Read-Only Collection Links",
        free: true,
        institutional: true,
      },
      {
        feature: "Multi-User Collaborative Team Workspaces",
        free: false,
        institutional: true,
      },
      {
        feature: "Shared Departmental Collection Libraries",
        free: false,
        institutional: true,
      },
    ],
  },
  {
    category: "Reference Managers & Export",
    rows: [
      {
        feature: "Two-Way Bidirectional Zotero Sync",
        free: true,
        institutional: true,
      },
      {
        feature: "BibTeX (.bib), RIS, and CSV Export",
        free: true,
        institutional: true,
      },
      {
        feature: "Direct DOI Resolution & Open-Access PDF Links",
        free: true,
        institutional: true,
      },
      {
        feature: "Institutional Repository Sync (DSpace, EPrints, Alma)",
        free: false,
        institutional: true,
      },
    ],
  },
  {
    category: "Security, Governance & Support",
    rows: [
      {
        feature: "Authentication",
        free: "Email & Google SSO",
        institutional: "SAML 2.0, Okta, Azure AD, EduGAIN",
      },
      {
        feature: "Automated Campus-Wide Provisioning (IP / Domain)",
        free: false,
        institutional: true,
      },
      {
        feature: "Institutional Impact & Literature Analytics Dashboard",
        free: false,
        institutional: true,
      },
      {
        feature: "Support Level",
        free: "Community & Guides",
        institutional: "Dedicated Account Rep & 24/7 SLA",
      },
      {
        feature: "Librarian Training & Faculty Onboarding Workshops",
        free: false,
        institutional: true,
      },
    ],
  },
];

export function PricingMatrix() {
  const renderCell = (val: string | boolean) => {
    if (typeof val === "boolean") {
      return val ? (
        <Check className="w-4 h-4 text-emerald-600 mx-auto" />
      ) : (
        <Minus className="w-4 h-4 text-gray-300 mx-auto" />
      );
    }
    return <span className="text-xs font-semibold text-gray-800">{val}</span>;
  };

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 mt-20">
      <div className="text-center mb-10">
        <h2 className="text-2xl sm:text-3xl font-extrabold text-gray-950">
          Compare Features in Detail
        </h2>
        <p className="mt-2 text-xs sm:text-sm text-gray-600">
          Everything individual researchers need is free forever. Campus-wide governance and analytics
          are available for institutions.
        </p>
      </div>

      <div className="bg-white rounded-3xl border border-gray-200 shadow-rr-s overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse min-w-[600px]">
            <thead>
              <tr className="border-b border-gray-200 bg-gray-50/70">
                <th className="py-4 px-6 text-xs font-bold uppercase tracking-wider text-gray-700 w-1/2">
                  Feature / Capability
                </th>
                <th className="py-4 px-6 text-xs font-bold uppercase tracking-wider text-gray-900 text-center w-1/4">
                  Free Researcher
                </th>
                <th className="py-4 px-6 text-xs font-bold uppercase tracking-wider text-gray-900 text-center w-1/4">
                  Institutional & Labs
                </th>
              </tr>
            </thead>
            <tbody>
              {MATRIX_DATA.map((cat, catIdx) => (
                <Fragment key={catIdx}>
                  <tr className="bg-gray-100/50 border-t border-b border-gray-200">
                    <td
                      colSpan={3}
                      className="py-2.5 px-6 text-[11px] font-extrabold uppercase tracking-wider text-gray-600"
                    >
                      {cat.category}
                    </td>
                  </tr>
                  {cat.rows.map((row, rowIdx) => (
                    <tr
                      key={rowIdx}
                      className="border-b border-gray-100 hover:bg-gray-50/50 transition-colors"
                    >
                      <td className="py-3.5 px-6 text-xs sm:text-sm text-gray-800 font-medium">
                        {row.feature}
                      </td>
                      <td className="py-3.5 px-6 text-center">{renderCell(row.free)}</td>
                      <td className="py-3.5 px-6 text-center">
                        {renderCell(row.institutional)}
                      </td>
                    </tr>
                  ))}
                </Fragment>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
