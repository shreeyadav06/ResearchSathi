"use client";

import dynamic from "next/dynamic";
import React from "react";
import "@/components/overleaf/overleaf.css";

// Client-only dynamic mount to prevent SSR canvas & CodeMirror evaluation
const OverleafWorkspace = dynamic(
  () => import("@/components/overleaf/OverleafWorkspace").then((mod) => mod.OverleafWorkspace),
  {
    ssr: false,
    loading: () => (
      <div className="w-screen h-screen flex flex-col items-center justify-center bg-[#fafaf9] text-gray-700 gap-3">
        <div className="w-8 h-8 border-3 border-teal-600 border-t-transparent rounded-full animate-spin" />
        <p className="text-xs font-medium text-gray-500">Initializing ResearchSathi Overleaf Workspace...</p>
      </div>
    ),
  }
);

export default function SplitAcademicWorkspacePage() {
  return (
    <main className="w-screen h-screen overflow-hidden bg-[#fafaf9]">
      <OverleafWorkspace />
    </main>
  );
}
