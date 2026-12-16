"use client";

import { useState, useEffect, useCallback, useRef } from "react";
import Link from "next/link";
import {
  X,
  Settings,
  Check,
  UserCheck,
  Clock,
  LogOut,
  Download,
  Upload,
  RotateCcw,
  RefreshCw,
  Trash2,
  Cpu,
  Sliders,
  FileCode2,
  Languages,
  User as UserIcon,
  ExternalLink,
} from "lucide-react";
import { User as UserType, getGuestUsageStatus } from "@/lib/auth";
import { projectApi } from "@/services/projectApi";
import { useSettingsStore } from "@/store/settingsStore";
import { useManuscriptStore } from "@/store/manuscriptStore";
import type { PipelineStatusResponse, RuntimeMetricsResponse, StorageUsageResponse, UserSettings } from "@/types/project";

export type SettingsTabId = "preferences" | "editor" | "nlp" | "account" | "system";

const TAB_CONFIG: Array<{ id: SettingsTabId; label: string; icon: typeof Sliders }> = [
  { id: "preferences", label: "Search & Graph", icon: Sliders },
  { id: "editor", label: "Editor & LaTeX", icon: FileCode2 },
  { id: "nlp", label: "AI & NLP", icon: Languages },
  { id: "account", label: "Account & Data", icon: UserIcon },
  { id: "system", label: "System & Zotero", icon: Cpu },
];

export interface SettingsPanelProps {
  user: UserType | null;
  minCitations: number;
  openAccessOnly: boolean;
  onUpdateFilters: (minCitations: number, openAccessOnly: boolean) => void;
  onClose?: () => void;
  onLogout?: () => void;
  initialTab?: SettingsTabId;
  isModal?: boolean;
}

export function SettingsPanel({
  user,
  minCitations,
  openAccessOnly,
  onUpdateFilters,
  onClose,
  onLogout,
  initialTab = "preferences",
  isModal = true,
}: SettingsPanelProps) {
  const {
    settings,
    hydrateFromBackend,
    updateSettings,
    importSettingsJson,
    resetSettings,
  } = useSettingsStore();
  const { setAutoCompile } = useManuscriptStore();

  const [activeTab, setActiveTab] = useState<SettingsTabId>(initialTab);
  const [draft, setDraft] = useState<UserSettings>(() => ({
    ...settings,
    minCitations: minCitations ?? settings.minCitations,
    openAccessOnly: openAccessOnly ?? settings.openAccessOnly,
  }));
  const [zoteroKey, setZoteroKey] = useState("");
  const [zoteroStatus, setZoteroStatus] = useState<string | null>(null);
  const [statusBanner, setStatusBanner] = useState<string | null>(null);
  const [metrics, setMetrics] = useState<RuntimeMetricsResponse | null>(null);
  const [pipelineStatus, setPipelineStatus] = useState<PipelineStatusResponse | null>(null);
  const [telemetryLoading, setTelemetryLoading] = useState(false);
  const [cacheClearing, setCacheClearing] = useState(false);
  const [storageUsage, setStorageUsage] = useState<StorageUsageResponse | null>(null);
  const [storageLoading, setStorageLoading] = useState(false);
  const [eraseConfirmOpen, setEraseConfirmOpen] = useState(false);
  const [erasingData, setErasingData] = useState(false);
  const importInputRef = useRef<HTMLInputElement>(null);
  const statusTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    void hydrateFromBackend();
    try {
      const savedZotero = sessionStorage.getItem("rs_zotero_api_key");
      if (savedZotero) setZoteroKey(savedZotero);
    } catch {}
    return () => {
      if (statusTimerRef.current) clearTimeout(statusTimerRef.current);
    };
  }, [hydrateFromBackend]);

  useEffect(() => {
    setDraft((prev) => ({
      ...prev,
      ...settings,
      minCitations: typeof minCitations === "number" ? minCitations : settings.minCitations,
      openAccessOnly: typeof openAccessOnly === "boolean" ? openAccessOnly : settings.openAccessOnly,
    }));
  }, [settings, minCitations, openAccessOnly]);

  const showBanner = useCallback((msg: string) => {
    setStatusBanner(msg);
    if (statusTimerRef.current) clearTimeout(statusTimerRef.current);
    statusTimerRef.current = setTimeout(() => setStatusBanner(null), 2600);
  }, []);

  const guestStatus = getGuestUsageStatus();
  const isGuest = Boolean(
    user?.isGuest ||
      user?.id?.startsWith("guest_") ||
      user?.authProvider === "guest" ||
      user?.fullName === "Guest" ||
      user?.fullName === "Guest Researcher"
  );
  const isGoogle = user?.authProvider === "google" || Boolean(user?.avatarUrl && !isGuest);

  const loadTelemetry = useCallback(async () => {
    if (isGuest) {
      setMetrics(null);
      setPipelineStatus(null);
      return;
    }
    setTelemetryLoading(true);
    try {
      const [m, p] = await Promise.all([
        projectApi.getRuntimeMetrics(),
        projectApi.getPipelineStatus(),
      ]);
      setMetrics(m);
      setPipelineStatus(p);
    } finally {
      setTelemetryLoading(false);
    }
  }, [isGuest]);

  const loadStorageUsage = useCallback(async () => {
    if (isGuest) {
      setStorageUsage(null);
      return;
    }
    setStorageLoading(true);
    try {
      const usage = await projectApi.getStorageUsage();
      setStorageUsage(usage);
    } finally {
      setStorageLoading(false);
    }
  }, [isGuest]);

  useEffect(() => {
    if (activeTab === "system") {
      void loadTelemetry();
    } else if (activeTab === "account") {
      void loadStorageUsage();
    }
  }, [activeTab, loadTelemetry, loadStorageUsage]);

  const handleSaveAllPreferences = async () => {
    onUpdateFilters(draft.minCitations, draft.openAccessOnly);
    setAutoCompile(draft.autoCompile);
    await updateSettings(draft);
    showBanner("Settings saved and synchronized.");
  };

  const handleResetDefaults = async () => {
    await resetSettings();
    const fresh = useSettingsStore.getState().settings;
    setDraft(fresh);
    onUpdateFilters(fresh.minCitations, fresh.openAccessOnly);
    setAutoCompile(fresh.autoCompile);
    showBanner("Restored default preferences.");
  };

  const handleClearCaches = async () => {
    setCacheClearing(true);
    try {
      const cleared = await projectApi.clearBackendCache();
      await loadTelemetry();
      if (cleared) {
        showBanner(
          `Cleared caches (AST: ${cleared.ast_memory_entries}, Embeddings: ${cleared.embedding_memory_entries}, Scraper: ${cleared.scraper_cache_entries}).`
        );
      } else {
        showBanner("Backend offline — could not clear server memory caches.");
      }
    } finally {
      setCacheClearing(false);
    }
  };

  const handleExportAll = () => {
    const safeUser = user
      ? {
          id: user.id,
          email: user.email,
          fullName: user.fullName,
          institution: user.institution,
          isGuest: Boolean(user.isGuest),
          authProvider: user.authProvider,
        }
      : null;
    const data = {
      user: safeUser,
      settings: draft,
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
    showBanner("Workspace backup exported.");
  };

  const handleImportJson = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const raw = JSON.parse(await file.text());
      const ok = await importSettingsJson(raw);
      if (ok) {
        const updated = useSettingsStore.getState().settings;
        setDraft(updated);
        onUpdateFilters(updated.minCitations, updated.openAccessOnly);
        setAutoCompile(updated.autoCompile);
        showBanner("Imported settings from JSON backup.");
      } else {
        showBanner("Invalid settings JSON format.");
      }
    } catch {
      showBanner("Failed to parse JSON settings file.");
    } finally {
      e.target.value = "";
    }
  };

  return (
    <div className="flex flex-col h-full">
      {/* Tab Strip */}
      <div
        role="tablist"
        aria-label="Settings Categories"
        className="grid grid-cols-2 sm:grid-cols-5 gap-1.5 p-2 bg-[#FFFFFF] border-b-[2.5px] border-[#141413] text-[11px] font-bold"
      >
        {TAB_CONFIG.map((tab) => {
          const Icon = tab.icon;
          const selected = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={selected}
              onClick={() => setActiveTab(tab.id)}
              className={`py-2 px-2 rounded-[5px] border-2 flex items-center justify-center gap-1.5 transition-colors ${
                selected
                  ? "bg-[#EEE4D1] text-[#141413] border-[#141413] shadow-[2px_2px_0_#141413]"
                  : "border-transparent text-[#4A443A] hover:text-[#141413] hover:bg-[#EEE4D1]/40"
              }`}
            >
              <Icon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span className="truncate">{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* Tab Content */}
      <div className={`p-5 sm:p-6 overflow-y-auto flex-1 ${isModal ? "max-h-[68vh]" : ""}`}>
        {statusBanner && (
          <div
            role="status"
            aria-live="polite"
            className="mb-4 p-2.5 rounded-[5px] bg-[#FFFFFF] border-2 border-[#141413] shadow-[2px_2px_0_#15803D] text-[#141413] text-xs font-bold flex items-center gap-1.5"
          >
            <Check className="w-4 h-4 text-[#15803D] shrink-0" aria-hidden="true" />
            <span>{statusBanner}</span>
          </div>
        )}

        {activeTab === "preferences" && (
          <div className="flex flex-col gap-3.5">
            <div className="p-4 bg-[#FFFFFF] border-2 border-[#141413] rounded-[6px] shadow-[3px_3px_0_#141413]">
              <label htmlFor="settings-min-cite" className="block text-xs font-bold text-[#141413] mb-2 tabular-nums">
                Minimum Citation Threshold: {draft.minCitations}
              </label>
              <input
                id="settings-min-cite"
                type="range"
                min="0"
                max="1000"
                step="50"
                value={draft.minCitations}
                onChange={(e) => setDraft((d) => ({ ...d, minCitations: parseInt(e.target.value, 10) || 0 }))}
                className="w-full accent-[#C4452D] cursor-pointer"
              />
              <div className="flex justify-between text-[10px] text-[#4A443A] mt-1 font-mono font-bold">
                <span>0 (All papers)</span>
                <span>500</span>
                <span>1000+</span>
              </div>
            </div>

            <label className="flex items-center justify-between p-4 bg-[#FFFFFF] border-2 border-[#141413] rounded-[6px] shadow-[3px_3px_0_#141413] cursor-pointer">
              <div>
                <div className="text-xs font-bold text-[#141413]">Open Access Only</div>
                <div className="text-[11px] font-medium text-[#4A443A]">
                  Prioritize papers with freely downloadable full-text PDFs
                </div>
              </div>
              <input
                id="settings-oa-only"
                type="checkbox"
                checked={draft.openAccessOnly}
                onChange={(e) => setDraft((d) => ({ ...d, openAccessOnly: e.target.checked }))}
                className="w-4 h-4 accent-[#C4452D] cursor-pointer"
              />
            </label>

            <div className="p-4 bg-[#FFFFFF] border-2 border-[#141413] rounded-[6px] shadow-[3px_3px_0_#141413] flex items-center justify-between gap-4">
              <div>
                <div className="text-xs font-bold text-[#141413]">Default Graph Layout</div>
                <div className="text-[11px] font-medium text-[#4A443A]">
                  Choose initial visualization mode on the Discovery Canvas
                </div>
              </div>
              <div className="flex items-center gap-1 border-2 border-[#141413] rounded-[5px] p-0.5 bg-[#EEE4D1]">
                {(["network", "timeline"] as const).map((mode) => (
                  <button
                    key={mode}
                    type="button"
                    onClick={() => setDraft((d) => ({ ...d, defaultGraphLayout: mode }))}
                    className={`px-2.5 py-1 rounded-[3px] text-[11px] font-bold capitalize ${
                      draft.defaultGraphLayout === mode
                        ? "bg-[#C4452D] text-[#FFFFFF]"
                        : "text-[#141413] hover:bg-[#FFFFFF]"
                    }`}
                  >
                    {mode}
                  </button>
                ))}
              </div>
            </div>

            <label className="flex items-center justify-between p-4 bg-[#FFFFFF] border-2 border-[#141413] rounded-[6px] shadow-[3px_3px_0_#141413] cursor-pointer">
              <div>
                <div className="text-xs font-bold text-[#141413]">Compact Candidate List Density</div>
                <div className="text-[11px] font-medium text-[#4A443A]">
                  Reduce paper card padding to fit more search hits per viewport
                </div>
              </div>
              <input
                type="checkbox"
                checked={draft.compactListDensity}
                onChange={(e) => setDraft((d) => ({ ...d, compactListDensity: e.target.checked }))}
                className="w-4 h-4 accent-[#C4452D] cursor-pointer"
              />
            </label>

            <label className="flex items-center justify-between p-4 bg-[#FFFFFF] border-2 border-[#141413] rounded-[6px] shadow-[3px_3px_0_#141413] cursor-pointer">
              <div>
                <div className="text-xs font-bold text-[#141413]">Reduced UI Motion</div>
                <div className="text-[11px] font-medium text-[#4A443A]">
                  Disable slide/fade UI animations for faster visual response
                </div>
              </div>
              <input
                type="checkbox"
                checked={draft.reducedMotion}
                onChange={(e) => setDraft((d) => ({ ...d, reducedMotion: e.target.checked }))}
                className="w-4 h-4 accent-[#C4452D] cursor-pointer"
              />
            </label>

            <button
              type="button"
              onClick={() => void handleSaveAllPreferences()}
              className="nb-btn nb-btn-primary mt-1 py-2.5 px-4 text-xs text-center"
            >
              Save & Apply Preferences
            </button>
          </div>
        )}

        {activeTab === "editor" && (
          <div className="flex flex-col gap-3.5">
            <div className="p-4 bg-[#FFFFFF] border-2 border-[#141413] rounded-[6px] shadow-[3px_3px_0_#141413]">
              <label htmlFor="settings-font-size" className="block text-xs font-bold text-[#141413] mb-2 tabular-nums">
                LaTeX Editor Font Size: {draft.editorFontSize}px
              </label>
              <input
                id="settings-font-size"
                type="range"
                min="12"
                max="18"
                step="1"
                value={draft.editorFontSize}
                onChange={(e) => setDraft((d) => ({ ...d, editorFontSize: parseInt(e.target.value, 10) || 13 }))}
                className="w-full accent-[#C4452D] cursor-pointer"
              />
              <div className="flex justify-between text-[10px] text-[#4A443A] mt-1 font-mono font-bold">
                <span>12px</span>
                <span>15px</span>
                <span>18px</span>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="flex items-center justify-between p-3.5 bg-[#FFFFFF] border-2 border-[#141413] rounded-[6px] shadow-[3px_3px_0_#141413] cursor-pointer">
                <span className="text-xs font-bold text-[#141413]">Word Wrap</span>
                <input
                  type="checkbox"
                  checked={draft.editorWordWrap}
                  onChange={(e) => setDraft((d) => ({ ...d, editorWordWrap: e.target.checked }))}
                  className="w-4 h-4 accent-[#C4452D]"
                />
              </label>

              <label className="flex items-center justify-between p-3.5 bg-[#FFFFFF] border-2 border-[#141413] rounded-[6px] shadow-[3px_3px_0_#141413] cursor-pointer">
                <span className="text-xs font-bold text-[#141413]">Line Numbers</span>
                <input
                  type="checkbox"
                  checked={draft.editorLineNumbers}
                  onChange={(e) => setDraft((d) => ({ ...d, editorLineNumbers: e.target.checked }))}
                  className="w-4 h-4 accent-[#C4452D]"
                />
              </label>
            </div>

            <label className="flex items-center justify-between p-4 bg-[#FFFFFF] border-2 border-[#141413] rounded-[6px] shadow-[3px_3px_0_#141413] cursor-pointer">
              <div>
                <div className="text-xs font-bold text-[#141413]">Auto-Compile After Edits</div>
                <div className="text-[11px] font-medium text-[#4A443A]">
                  Automatically trigger Tectonic PDF recompilation after idle typing
                </div>
              </div>
              <input
                type="checkbox"
                checked={draft.autoCompile}
                onChange={(e) => setDraft((d) => ({ ...d, autoCompile: e.target.checked }))}
                className="w-4 h-4 accent-[#C4452D]"
              />
            </label>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="p-3.5 bg-[#FFFFFF] border-2 border-[#141413] rounded-[6px] shadow-[3px_3px_0_#141413]">
                <label htmlFor="settings-tab-size" className="block text-[11px] font-bold text-[#141413] mb-1.5">
                  Indentation Width
                </label>
                <select
                  id="settings-tab-size"
                  value={draft.editorTabSize}
                  onChange={(e) => setDraft((d) => ({ ...d, editorTabSize: Number(e.target.value) === 4 ? 4 : 2 }))}
                  className="nb-input w-full p-2 text-xs font-bold"
                >
                  <option value={2}>2 Spaces</option>
                  <option value={4}>4 Spaces</option>
                </select>
              </div>

              <div className="p-3.5 bg-[#FFFFFF] border-2 border-[#141413] rounded-[6px] shadow-[3px_3px_0_#141413]">
                <label htmlFor="settings-citation-style" className="block text-[11px] font-bold text-[#141413] mb-1.5">
                  Default Citation Style
                </label>
                <select
                  id="settings-citation-style"
                  value={draft.defaultCitationStyle}
                  onChange={(e) =>
                    setDraft((d) => ({
                      ...d,
                      defaultCitationStyle: e.target.value as UserSettings["defaultCitationStyle"],
                    }))
                  }
                  className="nb-input w-full p-2 text-xs font-bold"
                >
                  <option value="ieee">IEEEtran (Conference)</option>
                  <option value="apa7">APA 7th Edition</option>
                  <option value="acm">ACM SIGCONF</option>
                  <option value="bibtex">Raw BibTeX</option>
                </select>
              </div>
            </div>

            <button
              type="button"
              onClick={() => void handleSaveAllPreferences()}
              className="nb-btn nb-btn-primary mt-1 py-2.5 px-4 text-xs text-center"
            >
              Save Editor Settings
            </button>
          </div>
        )}

        {activeTab === "nlp" && (
          <div className="flex flex-col gap-3.5">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="p-3.5 bg-[#FFFFFF] border-2 border-[#141413] rounded-[6px] shadow-[3px_3px_0_#141413]">
                <label htmlFor="settings-target-lang" className="block text-[11px] font-bold text-[#141413] mb-1.5">
                  Default Target Language
                </label>
                <select
                  id="settings-target-lang"
                  value={draft.defaultTargetLanguage}
                  onChange={(e) =>
                    setDraft((d) => ({
                      ...d,
                      defaultTargetLanguage: e.target.value as UserSettings["defaultTargetLanguage"],
                    }))
                  }
                  className="nb-input w-full p-2 text-xs font-bold"
                >
                  <option value="EN">English (EN)</option>
                  <option value="FR">French (FR)</option>
                  <option value="DE">German (DE)</option>
                  <option value="ES">Spanish (ES)</option>
                  <option value="ZH">Chinese (ZH)</option>
                  <option value="HI">Hindi (HI)</option>
                  <option value="JA">Japanese (JA)</option>
                </select>
              </div>

              <div className="p-3.5 bg-[#FFFFFF] border-2 border-[#141413] rounded-[6px] shadow-[3px_3px_0_#141413]">
                <label htmlFor="settings-copy-format" className="block text-[11px] font-bold text-[#141413] mb-1.5">
                  Citation Copy Format
                </label>
                <select
                  id="settings-copy-format"
                  value={draft.citationFormatOnCopy}
                  onChange={(e) =>
                    setDraft((d) => ({
                      ...d,
                      citationFormatOnCopy: e.target.value as UserSettings["citationFormatOnCopy"],
                    }))
                  }
                  className="nb-input w-full p-2 text-xs font-bold"
                >
                  <option value="cite">LaTeX (\cite&#123;key&#125;)</option>
                  <option value="bibtex">BibTeX Entry</option>
                  <option value="apa">APA Reference Text</option>
                </select>
              </div>
            </div>

            <label className="flex items-center justify-between p-4 bg-[#FFFFFF] border-2 border-[#141413] rounded-[6px] shadow-[3px_3px_0_#141413] cursor-pointer">
              <div>
                <div className="text-xs font-bold text-[#141413]">Section-Aware Hybrid Retrieval</div>
                <div className="text-[11px] font-medium text-[#4A443A]">
                  Boost IMRaD chunks matching question intent (Methodology, Results, Limitations)
                </div>
              </div>
              <input
                type="checkbox"
                checked={draft.sectionAwareRetrieval}
                onChange={(e) => setDraft((d) => ({ ...d, sectionAwareRetrieval: e.target.checked }))}
                className="w-4 h-4 accent-[#C4452D]"
              />
            </label>

            <label className="flex items-center justify-between p-4 bg-[#FFFFFF] border-2 border-[#141413] rounded-[6px] shadow-[3px_3px_0_#141413] cursor-pointer">
              <div>
                <div className="text-xs font-bold text-[#141413]">Show NLI Claim Verification Badges</div>
                <div className="text-[11px] font-medium text-[#4A443A]">
                  Display ENTAILED / NEUTRAL / CONTRADICTED indicators on grounded citations
                </div>
              </div>
              <input
                type="checkbox"
                checked={draft.showNliBadges}
                onChange={(e) => setDraft((d) => ({ ...d, showNliBadges: e.target.checked }))}
                className="w-4 h-4 accent-[#C4452D]"
              />
            </label>

            <button
              type="button"
              onClick={() => void handleSaveAllPreferences()}
              className="nb-btn nb-btn-primary mt-1 py-2.5 px-4 text-xs text-center"
            >
              Save AI & NLP Preferences
            </button>
          </div>
        )}

        {activeTab === "account" && (
          <div className="flex flex-col gap-3.5">
            {isGuest ? (
              <div className="flex flex-col gap-3">
                <div className="flex items-center gap-3.5 p-4 rounded-[6px] bg-[#FFFFFF] border-2 border-[#141413] shadow-[3px_3px_0_#141413]">
                  <div className="w-12 h-12 rounded-[6px] bg-[#C4452D] text-[#FFFFFF] border-2 border-[#141413] shadow-[2px_2px_0_#141413] font-bold flex items-center justify-center text-lg shrink-0">
                    <UserCheck className="w-6 h-6" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-bold text-[#141413]">Guest Researcher</span>
                      <span className="px-2 py-0.5 rounded-[4px] bg-[#EEE4D1] text-[#141413] border border-[#141413] text-[10px] font-bold">
                        Guest Mode
                      </span>
                    </div>
                    <div className="text-xs font-semibold text-[#4A443A] mt-0.5 truncate">
                      {user?.email || "guest@researchsathi.org"}
                    </div>
                    <div className="text-[11px] text-[#C4452D] font-bold mt-1 flex items-center gap-1 tabular-nums">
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
                  <div className="font-bold mb-1">Keep your collections forever</div>
                  <p className="text-[11px] font-medium text-[#4A443A] leading-relaxed mb-3">
                    Guest mode is temporary. Create a free researcher account or sign in with Google to persist manuscripts and settings permanently.
                  </p>
                  <div className="flex items-center gap-2">
                    <Link href="/signup" onClick={onClose} className="nb-btn nb-btn-primary py-1.5 px-3.5 text-xs">
                      Sign Up Free
                    </Link>
                    <Link href="/login" onClick={onClose} className="nb-btn bg-[#FFFFFF] hover:bg-[#EEE4D1] text-[#141413] py-1.5 px-3.5 text-xs">
                      Log In
                    </Link>
                  </div>
                </div>
              </div>
            ) : (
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
                  <div className="w-12 h-12 rounded-[6px] bg-[#C4452D] text-[#FFFFFF] font-bold flex items-center justify-center text-sm border-2 border-[#141413] shadow-[2px_2px_0_#141413] shrink-0">
                    {user?.fullName?.slice(0, 2).toUpperCase() || "RS"}
                  </div>
                )}
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-sm font-bold text-[#141413] truncate">
                      {user?.fullName || "Scholar Researcher"}
                    </span>
                    <span className="px-2 py-0.5 rounded-[4px] bg-[#EEE4D1] border-2 border-[#141413] text-[#141413] text-[10px] font-bold shrink-0">
                      {isGoogle ? "Google Account" : "Researcher"}
                    </span>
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
            )}

            {!isGuest && (
              <div className="p-4 rounded-[6px] bg-[#FFFFFF] border-2 border-[#141413] shadow-[3px_3px_0_#141413] flex flex-col gap-2.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="text-xs font-bold text-[#141413]">Server Storage & Quota</div>
                  <button
                    type="button"
                    onClick={() => void loadStorageUsage()}
                    disabled={storageLoading}
                    className="nb-btn bg-[#EEE4D1] hover:bg-[#FFFFFF] text-[#141413] py-1 px-2 text-[11px] disabled:opacity-50"
                  >
                    <RefreshCw className={`w-3 h-3 ${storageLoading ? "animate-spin" : ""}`} />
                    <span>{storageLoading ? "Checking" : "Refresh"}</span>
                  </button>
                </div>

                {storageUsage ? (
                  <>
                    <div className="flex items-center justify-between text-[11px] font-bold text-[#141413] tabular-nums">
                      <span>
                        {(storageUsage.disk.total_bytes / (1024 * 1024)).toFixed(2)} MB used
                      </span>
                      <span className="text-[#4A443A]">
                        {(storageUsage.disk.quota_bytes / (1024 * 1024)).toFixed(0)} MB limit (
                        {storageUsage.disk.percent_used.toFixed(1)}%)
                      </span>
                    </div>
                    <div className="w-full h-2.5 bg-[#EEE4D1] border-2 border-[#141413] rounded-[3px] overflow-hidden">
                      <div
                        className="h-full bg-[#C4452D]"
                        style={{ width: `${Math.min(100, Math.max(2, storageUsage.disk.percent_used))}%` }}
                      />
                    </div>
                    <div className="grid grid-cols-4 gap-1.5 text-[10px] font-bold text-[#141413] tabular-nums">
                      <div className="p-1.5 bg-[#EEE4D1] border border-[#141413] rounded-[4px] text-center">
                        <div className="text-[#4A443A]">Workspaces</div>
                        <div>{storageUsage.disk.project_count}</div>
                      </div>
                      <div className="p-1.5 bg-[#EEE4D1] border border-[#141413] rounded-[4px] text-center">
                        <div className="text-[#4A443A]">Papers</div>
                        <div>{storageUsage.sqlite.papers}</div>
                      </div>
                      <div className="p-1.5 bg-[#EEE4D1] border border-[#141413] rounded-[4px] text-center">
                        <div className="text-[#4A443A]">Sessions</div>
                        <div>{storageUsage.sqlite.sessions}</div>
                      </div>
                      <div className="p-1.5 bg-[#EEE4D1] border border-[#141413] rounded-[4px] text-center">
                        <div className="text-[#4A443A]">Messages</div>
                        <div>{storageUsage.sqlite.messages}</div>
                      </div>
                    </div>
                  </>
                ) : (
                  <div className="text-[11px] font-medium text-[#4A443A]">
                    {storageLoading ? "Calculating server storage usage..." : "Server storage metrics unavailable offline."}
                  </div>
                )}

                <div className="pt-1 border-t border-[#141413]/20 flex flex-wrap items-center justify-between gap-2">
                  {!eraseConfirmOpen ? (
                    <button
                      type="button"
                      onClick={() => setEraseConfirmOpen(true)}
                      className="nb-btn bg-[#FFFFFF] hover:bg-[#C4452D] text-[#C4452D] hover:text-[#FFFFFF] py-1.5 px-3 text-[11px]"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Erase All Server Data</span>
                    </button>
                  ) : (
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-[11px] font-bold text-[#C4452D]">
                        Permanently delete SQLite records and PDFs?
                      </span>
                      <button
                        type="button"
                        disabled={erasingData}
                        onClick={async () => {
                          setErasingData(true);
                          try {
                            const ok = await projectApi.eraseAccountData();
                            setEraseConfirmOpen(false);
                            if (ok) {
                              showBanner("Erased all server records and workspace PDFs.");
                              await loadStorageUsage();
                            } else {
                              showBanner("Could not erase server data (backend offline or unauthorized).");
                            }
                          } finally {
                            setErasingData(false);
                          }
                        }}
                        className="nb-btn bg-[#C4452D] text-[#FFFFFF] py-1 px-2.5 text-[11px] disabled:opacity-50"
                      >
                        {erasingData ? "Erasing..." : "Confirm Permanent Erasure"}
                      </button>
                      <button
                        type="button"
                        disabled={erasingData}
                        onClick={() => setEraseConfirmOpen(false)}
                        className="nb-btn bg-[#EEE4D1] text-[#141413] py-1 px-2.5 text-[11px]"
                      >
                        Cancel
                      </button>
                    </div>
                  )}
                </div>
              </div>
            )}

            <div className="pt-2 border-t-2 border-[#141413]/20 flex flex-col gap-2">
              <button
                type="button"
                onClick={handleExportAll}
                className="nb-btn bg-[#FFFFFF] hover:bg-[#EEE4D1] text-[#141413] w-full py-2 px-3 text-xs justify-center"
              >
                <Download className="w-3.5 h-3.5" /> Export All Data & Preferences (JSON)
              </button>

              <input
                ref={importInputRef}
                type="file"
                accept="application/json,.json"
                onChange={handleImportJson}
                className="hidden"
                aria-label="Import settings JSON backup"
              />
              <button
                type="button"
                onClick={() => importInputRef.current?.click()}
                className="nb-btn bg-[#FFFFFF] hover:bg-[#EEE4D1] text-[#141413] w-full py-2 px-3 text-xs justify-center"
              >
                <Upload className="w-3.5 h-3.5" /> Restore Preferences from JSON
              </button>

              <button
                type="button"
                onClick={() => void handleResetDefaults()}
                className="nb-btn bg-[#FFFFFF] hover:bg-[#EEE4D1] text-[#141413] w-full py-2 px-3 text-xs justify-center"
              >
                <RotateCcw className="w-3.5 h-3.5" /> Reset All Preferences to Defaults
              </button>

              {isModal && (
                <Link
                  href="/settings"
                  onClick={onClose}
                  className="nb-btn bg-[#FFFFFF] hover:bg-[#EEE4D1] text-[#141413] w-full py-2 px-3 text-xs justify-center"
                >
                  <ExternalLink className="w-3.5 h-3.5" /> Open Full-Page Settings Center
                </Link>
              )}

              {onLogout && (
                <button
                  type="button"
                  onClick={() => {
                    if (onClose) onClose();
                    onLogout();
                  }}
                  className="nb-btn bg-[#FFFFFF] hover:bg-[#C4452D] text-[#C4452D] hover:text-[#FFFFFF] w-full py-2 px-3 text-xs justify-center"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  {isGuest ? "Exit Guest Session" : "Log Out"}
                </button>
              )}
            </div>
          </div>
        )}

        {activeTab === "system" && (
          <div className="flex flex-col gap-4">
            {isGuest && (
              <div className="p-3.5 bg-[#EEE4D1] border-2 border-[#141413] rounded-[6px] text-xs font-semibold text-[#141413] flex items-center justify-between gap-3">
                <span>
                  Sign in with a verified researcher account to view server telemetry, clear server caches, or link Zotero.
                </span>
                <Link
                  href="/login"
                  onClick={onClose}
                  className="nb-btn nb-btn-primary py-1.5 px-3 text-[11px] shrink-0"
                >
                  Sign In
                </Link>
              </div>
            )}
            <div className="p-4 bg-[#FFFFFF] border-2 border-[#141413] rounded-[6px] shadow-[3px_3px_0_#141413]">
              <div className="flex items-center justify-between gap-2 mb-3">
                <div className="text-xs font-bold text-[#141413]">Backend Telemetry & Cache Health</div>
                <button
                  type="button"
                  onClick={() => void loadTelemetry()}
                  disabled={telemetryLoading || isGuest}
                  className="nb-btn bg-[#EEE4D1] hover:bg-[#FFFFFF] text-[#141413] py-1 px-2 text-[11px] disabled:opacity-50"
                >
                  <RefreshCw className={`w-3 h-3 ${telemetryLoading ? "animate-spin" : ""}`} />
                  <span>{telemetryLoading ? "Loading" : "Refresh"}</span>
                </button>
              </div>

              {isGuest ? (
                <div className="text-[11px] font-medium text-[#4A443A]">
                  Server telemetry is restricted to authenticated researcher accounts.
                </div>
              ) : metrics ? (
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11px] tabular-nums">
                  <div className="p-2 bg-[#EEE4D1] border border-[#141413] rounded-[4px]">
                    <div className="text-[#4A443A]">p50 / p95</div>
                    <div className="font-bold text-[#141413]">
                      {metrics.latency_ms.p50} / {metrics.latency_ms.p95} ms
                    </div>
                  </div>
                  <div className="p-2 bg-[#EEE4D1] border border-[#141413] rounded-[4px]">
                    <div className="text-[#4A443A]">Requests</div>
                    <div className="font-bold text-[#141413]">
                      {metrics.total_requests} ({(metrics.error_rate * 100).toFixed(1)}% err)
                    </div>
                  </div>
                  <div className="p-2 bg-[#EEE4D1] border border-[#141413] rounded-[4px]">
                    <div className="text-[#4A443A]">Corpus</div>
                    <div className="font-bold text-[#141413]">
                      {metrics.corpus.total_chunks ?? 0} chunks
                    </div>
                  </div>
                  <div className="p-2 bg-[#EEE4D1] border border-[#141413] rounded-[4px]">
                    <div className="text-[#4A443A]">VRAM</div>
                    <div className="font-bold text-[#141413]">
                      {pipelineStatus?.vram
                        ? `${pipelineStatus.vram.allocated_mb}/${pipelineStatus.vram.ceiling_mb} MB`
                        : "CPU / Cloud"}
                    </div>
                  </div>
                </div>
              ) : (
                <div className="text-[11px] font-medium text-[#4A443A]">
                  {telemetryLoading
                    ? "Fetching /api/health/metrics..."
                    : "Backend metrics unavailable (server offline)."}
                </div>
              )}

              <div className="mt-3 flex flex-wrap gap-2">
                <button
                  type="button"
                  disabled={cacheClearing || isGuest}
                  onClick={() => void handleClearCaches()}
                  className="nb-btn bg-[#FFFFFF] hover:bg-[#EEE4D1] text-[#141413] py-1.5 px-3 text-[11px] disabled:opacity-50"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>{cacheClearing ? "Clearing..." : "Clear Server Memory Cache"}</span>
                </button>
              </div>
            </div>

            <div className="p-4 bg-[#FFFFFF] border-2 border-[#141413] rounded-[6px] shadow-[3px_3px_0_#141413] flex flex-col gap-2.5">
              <div className="text-xs font-bold text-[#141413]">Zotero Library Sync</div>
              <p className="text-[11px] font-medium text-[#4A443A]">
                Save your Zotero User ID to backend settings and store your API key in this browser session only.
              </p>
              <div>
                <label htmlFor="settings-zotero-uid" className="block text-[11px] font-bold text-[#141413] mb-1">
                  Zotero User ID
                </label>
                <input
                  id="settings-zotero-uid"
                  type="text"
                  disabled={isGuest}
                  value={draft.zoteroUserId}
                  onChange={(e) => setDraft((d) => ({ ...d, zoteroUserId: e.target.value }))}
                  placeholder="e.g. 1234567"
                  className="nb-input w-full p-2 text-xs disabled:opacity-50"
                />
              </div>
              <div>
                <label htmlFor="settings-zotero-key" className="block text-[11px] font-bold text-[#141413] mb-1">
                  Zotero Session API Key
                </label>
                <input
                  id="settings-zotero-key"
                  type="password"
                  disabled={isGuest}
                  value={zoteroKey}
                  onChange={(e) => setZoteroKey(e.target.value)}
                  placeholder="Session-scoped private key"
                  className="nb-input w-full p-2 text-xs disabled:opacity-50"
                />
              </div>
              {zoteroStatus && <div className="text-[11px] font-bold text-[#15803D]">{zoteroStatus}</div>}
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={isGuest}
                  onClick={async () => {
                    await updateSettings({ zoteroUserId: draft.zoteroUserId });
                    try {
                      if (zoteroKey.trim()) sessionStorage.setItem("rs_zotero_api_key", zoteroKey.trim());
                    } catch {}
                    setZoteroStatus("Zotero ID saved; API key cached for active browser session.");
                  }}
                  className="nb-btn nb-btn-primary py-2 px-3 text-xs"
                >
                  Save Zotero Link
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    setZoteroKey("");
                    setDraft((d) => ({ ...d, zoteroUserId: "" }));
                    await updateSettings({ zoteroUserId: "" });
                    try {
                      sessionStorage.removeItem("rs_zotero_api_key");
                    } catch {}
                    setZoteroStatus("Cleared Zotero credentials.");
                  }}
                  className="nb-btn bg-[#FFFFFF] hover:bg-[#EEE4D1] text-[#141413] py-2 px-3 text-xs"
                >
                  Clear
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

interface SettingsModalProps {
  user: UserType | null;
  minCitations: number;
  openAccessOnly: boolean;
  onUpdateFilters: (minCitations: number, openAccessOnly: boolean) => void;
  onClose: () => void;
  onLogout?: () => void;
  initialTab?: SettingsTabId;
}

export function SettingsModal({
  user,
  minCitations,
  openAccessOnly,
  onUpdateFilters,
  onClose,
  onLogout,
  initialTab = "preferences",
}: SettingsModalProps) {
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onClose]);

  return (
    <div
      className="fixed inset-0 z-50 bg-[#141413]/55 flex items-center justify-center p-4 animate-in fade-in duration-150"
      role="dialog"
      aria-modal="true"
      aria-label="Settings and Preferences"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-2xl nb-card bg-[#EEE4D1] border-[3px] border-[#141413] shadow-[6px_6px_0_#141413] overflow-hidden flex flex-col">
        <div className="p-4 sm:p-5 border-b-[2.5px] border-[#141413] bg-[#EEE4D1] flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-[5px] bg-[#C4452D] border-2 border-[#141413] shadow-[2px_2px_0_#141413] flex items-center justify-center text-[#FFFFFF]">
              <Settings className="w-4 h-4" aria-hidden="true" />
            </div>
            <h2 className="text-base font-bold text-[#141413]">Settings & Preferences</h2>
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

        <SettingsPanel
          user={user}
          minCitations={minCitations}
          openAccessOnly={openAccessOnly}
          onUpdateFilters={onUpdateFilters}
          onClose={onClose}
          onLogout={onLogout}
          initialTab={initialTab}
          isModal
        />
      </div>
    </div>
  );
}
