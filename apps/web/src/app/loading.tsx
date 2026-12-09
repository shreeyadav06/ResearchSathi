import React from "react";

export default function RootLoading() {
  return (
    <div className="min-h-screen w-full bg-[#f4f1ea] text-[#141413] flex items-center justify-center p-6 font-sans">
      <div className="flex items-center gap-3 px-5 py-3 bg-[#fdfbf7] border-2 border-[#141413] rounded-xl shadow-[3px_3px_0px_#141413] text-sm font-semibold">
        <span className="inline-block w-3 h-3 rounded-full bg-teal-700 animate-pulse" />
        <span>Loading ResearchSathi workspace...</span>
      </div>
    </div>
  );
}
