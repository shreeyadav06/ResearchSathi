"use client";

import { useState } from "react";
import { X, Settings, User, Sliders, Database, Download, Check } from "lucide-react";
import { User as UserType } from "@/lib/auth";

interface SettingsModalProps {
  user: UserType | null;
  minCitations: number;
  openAccessOnly: boolean;
  onUpdateFilters: (minCitations: number, openAccessOnly: boolean) => void;
  onClose: () => void;
}

export function SettingsModal({
  user,
  minCitations,
  openAccessOnly,
  onUpdateFilters,
  onClose,
}: SettingsModalProps) {
  const [activeTab, setActiveTab] = useState<"account" | "preferences" | "zotero">("preferences");
  const [minCiteVal, setMinCiteVal] = useState(minCitations);
  const [oaVal, setOaVal] = useState(openAccessOnly);
  const [zoteroKey, setZoteroKey] = useState("");
  const [zoteroUserId, setZoteroUserId] = useState("");
  const [savedSuccess, setSavedSuccess] = useState(false);

  const handleSavePreferences = () => {
    onUpdateFilters(minCiteVal, oaVal);
    setSavedSuccess(true);
    setTimeout(() => {
      setSavedSuccess(false);
      onClose();
    }, 1200);
  };

  const handleExportAll = () => {
    const data = {
      user,
      collections: localStorage.getItem("rr_collections"),
      readingList: localStorage.getItem("rr_reading_list"),
      timestamp: new Date().toISOString(),
    };
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `researchrabbit_backup_${Date.now()}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/40 backdrop-blur-sm flex items-center justify-center p-4 animate-in fade-in duration-150">
      <div className="w-full max-w-lg bg-white rounded-3xl shadow-2xl border border-gray-100 overflow-hidden flex flex-col">
        {/* Header */}
        <div className="p-5 border-b border-gray-200 bg-gray-50/50 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Settings className="w-4 h-4 text-teal-600" />
            <h3 className="text-base font-bold text-gray-950">Settings & Preferences</h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded-lg hover:bg-gray-200 text-gray-400 hover:text-black transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Tab Strip */}
        <div className="grid grid-cols-3 p-1.5 bg-gray-100 border-b border-gray-200 text-xs font-semibold">
          <button
            type="button"
            onClick={() => setActiveTab("preferences")}
            className={`py-2 text-center rounded-lg transition-all ${
              activeTab === "preferences" ? "bg-white text-black shadow-sm font-bold" : "text-gray-500"
            }`}
          >
            Search & Graph
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("account")}
            className={`py-2 text-center rounded-lg transition-all ${
              activeTab === "account" ? "bg-white text-black shadow-sm font-bold" : "text-gray-500"
            }`}
          >
            Account
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("zotero")}
            className={`py-2 text-center rounded-lg transition-all ${
              activeTab === "zotero" ? "bg-white text-black shadow-sm font-bold" : "text-gray-500"
            }`}
          >
            Zotero Sync
          </button>
        </div>

        {/* Tab Content */}
        <div className="p-6">
          {activeTab === "preferences" && (
            <div className="flex flex-col gap-4">
              <div>
                <label className="block text-xs font-bold text-gray-700 uppercase tracking-wider mb-1">
                  Minimum Citation Threshold: {minCiteVal}
                </label>
                <input
                  type="range"
                  min="0"
                  max="1000"
                  step="50"
                  value={minCiteVal}
                  onChange={(e) => setMinCiteVal(parseInt(e.target.value))}
                  className="w-full accent-teal-600 cursor-pointer"
                />
                <div className="flex justify-between text-[10px] text-gray-400 mt-1 font-mono">
                  <span>0 (All papers)</span>
                  <span>500</span>
                  <span>1000+</span>
                </div>
              </div>

              <div className="flex items-center justify-between py-2 border-y border-gray-100">
                <div>
                  <div className="text-xs font-bold text-gray-900">Open Access Only</div>
                  <div className="text-[11px] text-gray-500">
                    Prioritize papers with freely downloadable full-text PDFs
                  </div>
                </div>
                <input
                  type="checkbox"
                  checked={oaVal}
                  onChange={(e) => setOaVal(e.target.checked)}
                  className="w-4 h-4 accent-teal-600 cursor-pointer rounded"
                />
              </div>

              {savedSuccess && (
                <div className="p-2.5 rounded-xl bg-emerald-50 text-emerald-800 text-xs font-semibold flex items-center gap-1.5">
                  <Check className="w-4 h-4 text-emerald-600" /> Preferences saved!
                </div>
              )}

              <button
                type="button"
                onClick={handleSavePreferences}
                className="mt-2 py-2.5 px-4 rounded-full bg-black hover:bg-gray-800 text-white font-bold text-xs shadow-sm transition-all text-center"
              >
                Apply Preferences
              </button>
            </div>
          )}

          {activeTab === "account" && (
            <div className="flex flex-col gap-4">
              <div className="flex items-center gap-3 p-3 rounded-2xl bg-gray-50 border border-gray-100">
                <div className="w-10 h-10 rounded-full bg-teal-100 text-teal-800 font-bold flex items-center justify-center text-sm">
                  {user?.fullName?.slice(0, 2) || "SR"}
                </div>
                <div>
                  <div className="text-xs font-bold text-gray-900">{user?.fullName || "Scholar Researcher"}</div>
                  <div className="text-[11px] text-gray-500">{user?.email || "scholar@researchsathi.org"}</div>
                </div>
              </div>

              <div className="pt-2 border-t border-gray-100">
                <button
                  type="button"
                  onClick={handleExportAll}
                  className="w-full py-2 px-3 rounded-xl border border-gray-300 hover:border-black text-xs font-semibold text-gray-700 flex items-center justify-center gap-1.5 transition-colors"
                >
                  <Download className="w-3.5 h-3.5" /> Export All Data & Collections (JSON)
                </button>
              </div>
            </div>
          )}

          {activeTab === "zotero" && (
            <div className="flex flex-col gap-3">
              <div className="text-xs text-gray-600 leading-relaxed">
                Connect your Zotero account to automatically synchronize paper collections, tags, and
                PDF annotations bidirectionally.
              </div>

              <div>
                <label className="block text-[11px] font-bold text-gray-700 uppercase tracking-wider mb-1">
                  Zotero User ID
                </label>
                <input
                  type="text"
                  value={zoteroUserId}
                  onChange={(e) => setZoteroUserId(e.target.value)}
                  placeholder="e.g. 1234567"
                  className="w-full p-2.5 rounded-xl border border-gray-300 text-xs outline-none focus:border-black"
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold text-gray-700 uppercase tracking-wider mb-1">
                  Zotero Private API Key
                </label>
                <input
                  type="password"
                  value={zoteroKey}
                  onChange={(e) => setZoteroKey(e.target.value)}
                  placeholder="••••••••••••••••"
                  className="w-full p-2.5 rounded-xl border border-gray-300 text-xs outline-none focus:border-black"
                />
              </div>

              <button
                type="button"
                onClick={() => {
                  setSavedSuccess(true);
                  setTimeout(() => setSavedSuccess(false), 2000);
                }}
                className="mt-2 py-2.5 px-4 rounded-full bg-black hover:bg-gray-800 text-white font-bold text-xs shadow-sm transition-all"
              >
                Link Zotero Library
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

