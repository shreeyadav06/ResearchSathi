import React from "react";
import { Check } from "lucide-react";

interface BreadcrumbPillProps {
  label?: string;
  authorYear?: string;
  hasCheck?: boolean;
  onClick?: () => void;
}

export const BreadcrumbPill: React.FC<BreadcrumbPillProps> = ({
  label = "References",
  authorYear = "Tuan, 2026",
  hasCheck = true,
  onClick
}) => {
  return (
    <div style={{ display: "inline-flex", alignItems: "center", gap: "6px" }}>
      <span style={{ fontSize: "13px", fontWeight: 500, color: "var(--text-secondary)" }}>
        {label} <span style={{ color: "var(--text-muted)" }}>of</span>
      </span>
      <button
        onClick={onClick}
        className="rr-breadcrumb-pill"
        style={{ cursor: onClick ? "pointer" : "default" }}
        title={`${label} of ${authorYear}`}
      >
        {hasCheck && <Check size={12} strokeWidth={2.6} style={{ color: "var(--brand-saved-icon)" }} />}
        <span>{authorYear}</span>
      </button>
    </div>
  );
};
