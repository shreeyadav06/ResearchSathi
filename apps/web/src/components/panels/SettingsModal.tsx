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
    <div className="fixed inset-0 z-50 bg-[#141413]/55 flex items-center justify-center p-4 animate-in fade-in duration-150" role="dialog" aria-modal="true" aria-label="Settings and Preferences">
      <div className="w-full max-w-lg nb-card bg-[#EEE4D1] border-[3px] border-[#141413] shadow-[6px_6px_0_#141413] overflow-hidden flex flex-col">
        {/* Header */}
        <div className="p-5 border-b-[2.5px] border-[#141413] bg-[#EEE4D1] flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-[5px] bg-[#C4452D] border-2 border-[#141413] shadow-[2px_2px_0_#141413] flex items-center justify-center text-[#FFFFFF]">
              <Settings className="w-4 h-4" aria-hidden="true" />
            </div>
            <h2 className="text-base font-extrabold text-[#141413]">Settings & Preferences</h2>
          </div>
          <button
            type="button"
            aria-label="Close settings modal"
            onClick={onClose}
            className="nb-icon-btn p-1.5"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Tab Strip */}
        <div className="grid grid-cols-3 gap-1.5 p-2 bg-[#FFFFFF] border-b-[2.5px] border-[#141413] text-xs font-extrabold">
          <button
            type="button"
            onClick={() => setActiveTab("preferences")}
            className={`py-2 text-center rounded-[5px] border-2 transition-colors ${
              activeTab === "preferences"
                ? "bg-[#FFFFFF] text-[#141413] border-[#141413] shadow-[2px_2px_0_#141413]"
                : "border-transparent text-[#4A443A] hover:text-[#141413]"
            }`}
          >
            Search & Graph
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("account")}
            className={`py-2 text-center rounded-[5px] border-2 transition-colors ${
              activeTab === "account"
                ? "bg-[#FFFFFF] text-[#141413] border-[#141413] shadow-[2px_2px_0_#141413]"
                : "border-transparent text-[#4A443A] hover:text-[#141413]"
            }`}
          >
            Account
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("zotero")}
            className={`py-2 text-center rounded-[5px] border-2 transition-colors ${
              activeTab === "zotero"
                ? "bg-[#FFFFFF] text-[#141413] border-[#141413] shadow-[2px_2px_0_#141413]"
                : "border-transparent text-[#4A443A] hover:text-[#141413]"
            }`}
          >
            Zotero Sync
          </button>
        </div>

        {/* Tab Content */}
        <div className="p-6">
          {activeTab === "preferences" && (
            <div className="flex flex-col gap-4">
              <div className="p-4 bg-[#FFFFFF] border-2 border-[#141413] rounded-[6px] shadow-[3px_3px_0_#141413]">
                <label htmlFor="settings-min-cite" className="block text-xs font-extrabold text-[#141413] uppercase tracking-wider mb-2">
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
                  className="w-full accent-[#C4452D] cursor-pointer"
                />
                <div className="flex justify-between text-[10px] text-[#4A443A] mt-1 font-mono font-bold">
                  <span>0 (All papers)</span>
                  <span>500</span>
                  <span>1000+</span>
                </div>
              </div>

              <div className="flex items-center justify-between p-4 bg-[#FFFFFF] border-2 border-[#141413] rounded-[6px] shadow-[3px_3px_0_#141413]">
                <div>
                  <label htmlFor="settings-oa-only" className="text-xs font-extrabold text-[#141413] cursor-pointer">Open Access Only</label>
                  <div className="text-[11px] font-medium text-[#4A443A]">
                    Prioritize papers with freely downloadable full-text PDFs
                  </div>
                </div>
                <input
                  id="settings-oa-only"
                  type="checkbox"
                  checked={oaVal}
                  onChange={(e) => setOaVal(e.target.checked)}
                  className="w-4 h-4 accent-[#C4452D] cursor-pointer"
                />
              </div>

              {savedSuccess && (
                <div className="p-2.5 rounded-[5px] bg-[#FFFFFF] border-2 border-[#141413] shadow-[2px_2px_0_#15803D] text-[#141413] text-xs font-extrabold flex items-center gap-1.5">
                  <Check className="w-4 h-4 text-[#15803D]" /> Preferences saved!
                </div>
              )}

              <button
                type="button"
                onClick={handleSavePreferences}
                className="nb-btn nb-btn-primary mt-1 py-2.5 px-4 text-xs text-center"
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
                  <div className="flex items-center gap-3.5 p-4 rounded-[6px] bg-[#FFFFFF] border-2 border-[#141413] shadow-[3px_3px_0_#141413]">
                    <div className="w-12 h-12 rounded-[6px] bg-[#C4452D] text-[#FFFFFF] border-2 border-[#141413] shadow-[2px_2px_0_#141413] font-extrabold flex items-center justify-center text-lg shrink-0">
                      <UserCheck className="w-6 h-6" />
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-extrabold text-[#141413]">Guest Researcher</span>
                        <span className="px-2 py-0.5 rounded-[4px] bg-[#EEE4D1] text-[#141413] border border-[#141413] text-[10px] font-extrabold uppercase tracking-wider">
                          Guest Mode
                        </span>
                      </div>
                      <div className="text-xs font-semibold text-[#4A443A] mt-0.5 truncate">
                        {user?.email || "guest@researchsathi.org"}
                      </div>
                      <div className="text-[11px] text-[#C4452D] font-bold mt-1 flex items-center gap-1">
                        <Clock className="w-3.5 h-3.5 text-[#C4452D] shrink-0" />
                        <span>
                          {guestStatus.remainingMinutes > 0
                            ? `${guestStatus.remainingMinutes}m remaining today (1 hr/24 hrs limit)`
                            : "Guest session expired"}
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="p-4 rounded-[6px] bg-[#FFFFFF] border-2 border-[#141413] shadow-[3px_3px_0_#141413] text-[#141413] text-xs">
                    <div className="font-extrabold flex items-center gap-1.5 mb-1">
                      Keep your collections forever
                    </div>
                    <p className="text-[11px] font-medium text-[#4A443A] leading-relaxed mb-3">
                      Guest mode is temporary. Create a free researcher account or sign in with Google to save your literature maps, reading lists, and Zotero sync indefinitely.
                    </p>
                    <div className="flex items-center gap-2">
                      <Link
                        href="/signup"
                        onClick={onClose}
                        className="nb-btn nb-btn-primary py-1.5 px-3.5 text-xs text-center"
                      >
                        Sign Up Free
                      </Link>
                      <Link
                        href="/login"
                        onClick={onClose}
                        className="nb-btn bg-[#FFFFFF] hover:bg-[#EEE4D1] text-[#141413] py-1.5 px-3.5 text-xs text-center"
                      >
                        Log In
                      </Link>
                    </div>
                  </div>
                </div>
              ) : (
                /* Authenticated (Google or Email) Account View */
                <div className="flex flex-col gap-3">
                  <div className="flex items-center gap-3.5 p-4 rounded-[6px] bg-[#FFFFFF] border-2 border-[#141413] shadow-[3px_3px_0_#141413]">
                    {user?.avatarUrl ? (
                      /* eslint-disable-next-line @next/next/no-img-element */
                      <img
                        src={user.avatarUrl}
                        alt={user.fullName || "User Avatar"}
                        className="w-12 h-12 rounded-[6px] object-cover border-2 border-[#141413] shadow-[2px_2px_0_#141413] shrink-0"
                        referrerPolicy="no-referrer"
                      />
                    ) : (
                      <div className="w-12 h-12 rounded-[6px] bg-[#C4452D] text-[#FFFFFF] font-extrabold flex items-center justify-center text-sm border-2 border-[#141413] shadow-[2px_2px_0_#141413] shrink-0">
                        {user?.fullName?.slice(0, 2).toUpperCase() || "RS"}
                      </div>
                    )}
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-sm font-extrabold text-[#141413] truncate">
                          {user?.fullName || "Scholar Researcher"}
                        </span>
                        {isGoogle ? (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-[4px] bg-[#EEE4D1] border-2 border-[#141413] text-[#141413] text-[10px] font-extrabold shrink-0">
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
                          <span className="px-2 py-0.5 rounded-[4px] bg-[#EEE4D1] border-2 border-[#141413] text-[#141413] text-[10px] font-extrabold shrink-0">
                            Researcher
                          </span>
                        )}
                      </div>
                      <div className="text-xs font-semibold text-[#4A443A] mt-0.5 truncate">
                        {user?.email || "scholar@researchsathi.org"}
                      </div>
                      {user?.institution && (
                        <div className="text-[11px] font-semibold text-[#4A443A] mt-0.5 truncate">
                          {user.institution}
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              )}

              {/* Data Export & Actions */}
              <div className="pt-2 border-t-2 border-[#141413]/20 flex flex-col gap-2.5">
                <button
                  type="button"
                  onClick={handleExportAll}
                  className="nb-btn bg-[#FFFFFF] hover:bg-[#EEE4D1] text-[#141413] w-full py-2 px-3 text-xs"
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
                    className="nb-btn bg-[#FFFFFF] hover:bg-[#C4452D] text-[#C4452D] hover:text-[#FFFFFF] w-full py-2 px-3 text-xs"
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
              <div className="text-xs font-semibold text-[#4A443A] leading-relaxed">
                Connect your Zotero account to automatically synchronize paper collections, tags, and
                PDF annotations bidirectionally.
              </div>

              <div>
                <label className="block text-[11px] font-extrabold text-[#141413] uppercase tracking-wider mb-1">
                  Zotero User ID
                </label>
                <input
                  type="text"
                  value={zoteroUserId}
                  onChange={(e) => setZoteroUserId(e.target.value)}
                  placeholder="e.g. 1234567"
                  className="nb-input w-full p-2.5 text-xs"
                />
              </div>

              <div>
                <label className="block text-[11px] font-extrabold text-[#141413] uppercase tracking-wider mb-1">
                  Zotero Private API Key
                </label>
                <input
                  type="password"
                  value={zoteroKey}
                  onChange={(e) => setZoteroKey(e.target.value)}
                  placeholder="••••••••••••••••"
                  className="nb-input w-full p-2.5 text-xs"
                />
              </div>

              <button
                type="button"
                onClick={() => {
                  setSavedSuccess(true);
                  setTimeout(() => setSavedSuccess(false), 2000);
                }}
                className="nb-btn nb-btn-primary mt-2 py-2.5 px-4 text-xs"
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
