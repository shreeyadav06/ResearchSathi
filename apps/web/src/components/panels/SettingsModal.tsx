"use client";

import { useState, useEffect } from "react";
import Link from "next/link";
import {
  X,
  Settings,
  User,
  Sliders,
  Database,
  Download,
  Check,
  UserCheck,
  Clock,
  LogOut,
} from "lucide-react";
import { User as UserType, getGuestUsageStatus } from "@/lib/auth";

interface SettingsModalProps {
  user: UserType | null;
  minCitations: number;
  openAccessOnly: boolean;
  onUpdateFilters: (minCitations: number, openAccessOnly: boolean) => void;
  onClose: () => void;
  onLogout?: () => void;
}

export function SettingsModal({
  user,
  minCitations,
  openAccessOnly,
  onUpdateFilters,
  onClose,
  onLogout,
}: SettingsModalProps) {
  const [activeTab, setActiveTab] = useState<"account" | "preferences" | "zotero">("account");
  const [minCiteVal, setMinCiteVal] = useState(minCitations);
  const [oaVal, setOaVal] = useState(openAccessOnly);
  const [zoteroKey, setZoteroKey] = useState("");
  const [zoteroUserId, setZoteroUserId] = useState("");
  const [savedSuccess, setSavedSuccess] = useState(false);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onClose]);

  const guestStatus = getGuestUsageStatus();
  const isGuest = Boolean(
    user?.isGuest ||
    user?.id?.startsWith("guest_") ||
    user?.authProvider === "guest" ||
    user?.fullName === "Guest" ||
    user?.fullName === "Guest Researcher"
  );
  const isGoogle = user?.authProvider === "google" || Boolean(user?.avatarUrl && !isGuest);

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
      collections: typeof window !== "undefined" ? localStorage.getItem("rr_collections") : null,
      readingList: typeof window !== "undefined" ? localStorage.getItem("rr_reading_list") : null,
      timestamp: new Date().toISOString(),
    };
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `researchsathi_backup_${Date.now()}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/40 backdrop-blur-sm flex items-center justify-center p-4 animate-in fade-in duration-150" role="dialog" aria-modal="true" aria-label="Settings and Preferences">
      <div className="w-full max-w-lg bg-white rounded-2xl shadow-2xl border border-gray-200 overflow-hidden flex flex-col">
        {/* Header */}
        <div className="p-5 border-b border-gray-200 bg-gray-50/50 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Settings className="w-4 h-4 text-teal-600" aria-hidden="true" />
            <h2 className="text-base font-bold text-gray-950">Settings & Preferences</h2>
          </div>
          <button
            type="button"
            aria-label="Close settings modal"
            onClick={onClose}
            className="p-1 rounded-lg hover:bg-gray-200 text-gray-500 hover:text-black transition-colors"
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
                <label htmlFor="settings-min-cite" className="block text-xs font-bold text-gray-700 uppercase tracking-wider mb-1">
                  Minimum Citation Threshold: {minCiteVal}
                </label>
                <input
                  id="settings-min-cite"
                  type="range"
                  min="0"
                  max="1000"
                  step="50"
                  value={minCiteVal}
                  onChange={(e) => setMinCiteVal(parseInt(e.target.value))}
                  className="w-full accent-teal-600 cursor-pointer"
                />
                <div className="flex justify-between text-[10px] text-gray-500 mt-1 font-mono">
                  <span>0 (All papers)</span>
                  <span>500</span>
                  <span>1000+</span>
                </div>
              </div>

              <div className="flex items-center justify-between py-2 border-y border-gray-100">
                <div>
                  <label htmlFor="settings-oa-only" className="text-xs font-bold text-gray-900 cursor-pointer">Open Access Only</label>
                  <div className="text-[11px] text-gray-500">
                    Prioritize papers with freely downloadable full-text PDFs
                  </div>
                </div>
                <input
                  id="settings-oa-only"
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
              {isGuest ? (
                /* Guest Account View */
                <div className="flex flex-col gap-3">
                  <div className="flex items-center gap-3.5 p-4 rounded-2xl bg-teal-50/70 border border-teal-200/90 shadow-sm">
                    <div className="w-12 h-12 rounded-full bg-teal-700 text-white font-extrabold flex items-center justify-center text-lg shadow-sm shrink-0">
                      <UserCheck className="w-6 h-6" />
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-extrabold text-gray-950">Guest Researcher</span>
                        <span className="px-2 py-0.5 rounded-full bg-teal-200/80 text-teal-900 text-[10px] font-bold uppercase tracking-wider">
                          Guest Mode
                        </span>
                      </div>
                      <div className="text-xs text-gray-600 mt-0.5 truncate">
                        {user?.email || "guest@researchsathi.org"}
                      </div>
                      <div className="text-[11px] text-teal-800 font-semibold mt-1 flex items-center gap-1">
                        <Clock className="w-3.5 h-3.5 text-teal-700 shrink-0" />
                        <span>
                          {guestStatus.remainingMinutes > 0
                            ? `${guestStatus.remainingMinutes}m remaining today (1 hr/24 hrs limit)`
                            : "Guest session expired"}
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="p-4 rounded-2xl bg-amber-50/90 border border-amber-200 text-amber-950 text-xs">
                    <div className="font-bold flex items-center gap-1.5 mb-1 text-amber-900">
                      Keep your collections forever
                    </div>
                    <p className="text-[11px] text-amber-800 leading-relaxed mb-3">
                      Guest mode is temporary. Create a free researcher account or sign in with Google to save your literature maps, reading lists, and Zotero sync indefinitely.
                    </p>
                    <div className="flex items-center gap-2">
                      <Link
                        href="/signup"
                        onClick={onClose}
                        className="py-1.5 px-3.5 rounded-full bg-black hover:bg-gray-800 text-white font-bold text-xs shadow-sm transition-all text-center"
                      >
                        Sign Up Free
                      </Link>
                      <Link
                        href="/login"
                        onClick={onClose}
                        className="py-1.5 px-3.5 rounded-full border border-gray-300 hover:border-black text-gray-800 font-semibold text-xs bg-white transition-all text-center"
                      >
                        Log In
                      </Link>
                    </div>
                  </div>
                </div>
              ) : (
                /* Authenticated (Google or Email) Account View */
                <div className="flex flex-col gap-3">
                  <div className="flex items-center gap-3.5 p-4 rounded-2xl bg-gray-50 border border-gray-200/80 shadow-sm">
                    {user?.avatarUrl ? (
                      /* eslint-disable-next-line @next/next/no-img-element */
                      <img
                        src={user.avatarUrl}
                        alt={user.fullName || "User Avatar"}
                        className="w-12 h-12 rounded-full object-cover border border-teal-200 shadow-sm shrink-0"
                        referrerPolicy="no-referrer"
                      />
                    ) : (
                      <div className="w-12 h-12 rounded-full bg-teal-100 text-teal-900 font-extrabold flex items-center justify-center text-sm border border-teal-200 shadow-sm shrink-0">
                        {user?.fullName?.slice(0, 2).toUpperCase() || "RS"}
                      </div>
                    )}
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-extrabold text-gray-950 truncate">
                          {user?.fullName || "Scholar Researcher"}
                        </span>
                        {isGoogle ? (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-blue-50 border border-blue-200 text-blue-700 text-[10px] font-bold shrink-0">
                            <svg className="w-3 h-3" viewBox="0 0 24 24">
                              <path
                                fill="#4285F4"
                                d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
                              />
                              <path
                                fill="#34A853"
                                d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                              />
                              <path
                                fill="#FBBC05"
                                d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z"
                              />
                              <path
                                fill="#EA4335"
                                d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z"
                              />
                            </svg>
                            Google Account
                          </span>
                        ) : (
                          <span className="px-2 py-0.5 rounded-full bg-teal-50 border border-teal-200 text-teal-800 text-[10px] font-bold shrink-0">
                            Researcher
                          </span>
                        )}
                      </div>
                      <div className="text-xs text-gray-600 mt-0.5 truncate">
                        {user?.email || "scholar@researchsathi.org"}
                      </div>
                      {user?.institution && (
                        <div className="text-[11px] text-gray-400 mt-0.5 truncate">
                          {user.institution}
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              )}

              {/* Data Export & Actions */}
              <div className="pt-2 border-t border-gray-100 flex flex-col gap-2">
                <button
                  type="button"
                  onClick={handleExportAll}
                  className="w-full py-2 px-3 rounded-xl border border-gray-300 hover:border-black text-xs font-semibold text-gray-700 flex items-center justify-center gap-1.5 transition-colors"
                >
                  <Download className="w-3.5 h-3.5" /> Export All Data & Collections (JSON)
                </button>

                {onLogout && (
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onLogout();
                    }}
                    className="w-full py-2 px-3 rounded-xl border border-red-200 hover:border-red-400 text-xs font-semibold text-red-600 hover:bg-red-50 flex items-center justify-center gap-1.5 transition-colors"
                  >
                    <LogOut className="w-3.5 h-3.5" />
                    {isGuest ? "Exit Guest Session" : "Log Out"}
                  </button>
                )}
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
