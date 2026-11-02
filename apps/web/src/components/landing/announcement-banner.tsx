"use client";

import { useState, useEffect } from "react";
import Link from "next/link";
import { X, Sparkles } from "lucide-react";

export function AnnouncementBanner() {
  const [dismissed, setDismissed] = useState(true); // default hidden to prevent hydration flash

  useEffect(() => {
    const isDismissed = localStorage.getItem("rr_banner_dismissed");
    if (!isDismissed) {
      setDismissed(false);
    }
  }, []);

  const handleDismiss = () => {
    setDismissed(true);
    try {
      localStorage.setItem("rr_banner_dismissed", "true");
    } catch {
      // storage unavailable
    }
  };

  if (dismissed) return null;

  return (
    <div
      id="homepage-announcement-banner"
      className="w-full bg-[#111111] text-white text-xs py-2 px-4 flex items-center justify-between border-b border-gray-800 transition-all duration-200"
    >
      <div className="flex items-center justify-center flex-1 gap-2 flex-wrap text-center">
        <span className="inline-flex items-center gap-1 bg-emerald-500/20 text-emerald-300 border border-emerald-400/30 px-2 py-0.5 rounded text-[11px] font-bold uppercase tracking-wider">
          <Sparkles className="w-3 h-3 text-emerald-400" />
          New Talk
        </span>
        <span className="text-gray-300">
          Strategies for managing literature reviews and uncertainty with Professor Mewburn, Director of Research Development ANU.
        </span>
        <Link
          href="/pricing"
          className="underline font-semibold text-white hover:text-emerald-300 transition-colors ml-1"
        >
          Learn more & register →
        </Link>
      </div>

      <button
        onClick={handleDismiss}
        aria-label="Dismiss banner"
        className="text-gray-400 hover:text-white p-1 text-xs leading-none ml-2 transition-colors rounded hover:bg-white/10"
      >
        <X className="w-3.5 h-3.5" />
      </button>
    </div>
  );
}
