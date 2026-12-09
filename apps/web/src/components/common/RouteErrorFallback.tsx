"use client";

import React from "react";
import Link from "next/link";

interface RouteErrorFallbackProps {
  error: Error & { digest?: string };
  reset: () => void;
  title?: string;
  backHref?: string;
  backLabel?: string;
}

export function RouteErrorFallback({
  error,
  reset,
  title = "Workspace Encountered an Unexpected Error",
  backHref = "/",
  backLabel = "Return Home",
}: RouteErrorFallbackProps) {
  return (
    <div className="min-h-screen w-full bg-[#f4f1ea] text-[#141413] flex items-center justify-center p-6 font-sans">
      <div className="max-w-lg w-full bg-[#fdfbf7] border-2 border-[#141413] rounded-2xl p-6 shadow-[4px_4px_0px_#141413] flex flex-col gap-4">
        <div className="text-xs font-mono uppercase tracking-wider px-2.5 py-1 rounded bg-amber-100 border border-[#141413] w-fit font-semibold">
          Recovery Boundary
        </div>
        <h1 className="text-xl font-bold text-[#141413]">{title}</h1>
        <p className="text-sm text-[#4a4843] leading-relaxed">
          {error?.message || "A client rendering error occurred. Your saved workspace state remains intact."}
        </p>
        {error?.digest && (
          <p className="text-xs font-mono text-[#6b6860]">Digest: {error.digest}</p>
        )}
        <div className="flex items-center gap-3 pt-2">
          <button
            type="button"
            onClick={() => reset()}
            className="px-4 py-2 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs font-semibold border border-[#141413] shadow-[2px_2px_0px_#141413] transition-transform active:translate-y-0.5"
          >
            Try Again
          </button>
          <Link
            href={backHref}
            className="px-4 py-2 rounded-xl bg-white hover:bg-[#ebe6db] text-[#141413] text-xs font-semibold border border-[#141413]"
          >
            {backLabel}
          </Link>
        </div>
      </div>
    </div>
  );
}
