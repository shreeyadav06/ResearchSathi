"use client";

import dynamic from "next/dynamic";
import React from "react";
import { Mascot } from "@/components/mascot/Mascot";
import "@/components/overleaf/overleaf.css";

// Client-only dynamic mount to prevent SSR canvas & CodeMirror evaluation
const OverleafWorkspace = dynamic(
  () => import("@/components/overleaf/OverleafWorkspace").then((mod) => mod.OverleafWorkspace),
  {
    ssr: false,
    loading: () => (
      <div className="w-screen h-screen flex flex-col items-center justify-center bg-[#D9C9A5] text-[#141413] gap-3">
        <Mascot state="loading" size={88} alt="Initializing Overleaf Workspace" />
        <p className="text-xs font-bold text-[#141413]">Initializing ResearchSathi Overleaf Workspace...</p>
      </div>
    ),
  }
);

export default function SplitAcademicWorkspacePage() {
  return (
    <main className="w-screen h-screen overflow-hidden bg-[#D9C9A5]">
      <OverleafWorkspace />
    </main>
  );
}
