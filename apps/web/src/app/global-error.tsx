"use client";

import React from "react";

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <html lang="en">
      <body className="min-h-screen w-full bg-[#f4f1ea] text-[#141413] flex items-center justify-center p-6 font-sans">
        <div className="max-w-lg w-full bg-[#fdfbf7] border-2 border-[#141413] rounded-2xl p-6 shadow-[4px_4px_0px_#141413] flex flex-col gap-4">
          <h1 className="text-xl font-bold">ResearchSathi Application Error</h1>
          <p className="text-sm text-[#4a4843]">
            {error?.message || "An unexpected critical error interrupted rendering."}
          </p>
          <button
            type="button"
            onClick={() => reset()}
            className="px-4 py-2 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs font-semibold border border-[#141413] w-fit"
          >
            Reload Workspace
          </button>
        </div>
      </body>
    </html>
  );
}
