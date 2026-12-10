"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, Settings } from "lucide-react";
import { getStoredUser, logoutUser, User } from "@/lib/auth";
import { SettingsPanel, SettingsTabId } from "@/components/panels/SettingsModal";
import { useSettingsStore } from "@/store/settingsStore";

const VALID_TABS: SettingsTabId[] = ["preferences", "editor", "nlp", "account", "system"];

export default function SettingsPage() {
  const router = useRouter();
  const { settings, updateSettings } = useSettingsStore();
  const [user, setUser] = useState<User | null>(null);
  const [initialTab, setInitialTab] = useState<SettingsTabId>("preferences");
  const [ready, setReady] = useState(false);

  useEffect(() => {
    setUser(getStoredUser());
    try {
      const qTab = new URLSearchParams(window.location.search).get("tab") as SettingsTabId | null;
      if (qTab && VALID_TABS.includes(qTab)) {
        setInitialTab(qTab);
      }
    } catch {}
    setReady(true);
  }, []);

  return (
    <div className="min-h-screen bg-[#D9C9A5] text-[#141413] p-4 sm:p-8" data-theme="neo-brutalism">
      <div className="max-w-4xl mx-auto flex flex-col gap-5">
        <header className="bg-[#EEE4D1] border-[3px] border-[#141413] rounded-[8px] shadow-[6px_6px_0_#141413] p-4 sm:p-5 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-[6px] bg-[#C4452D] border-2 border-[#141413] shadow-[2px_2px_0_#141413] flex items-center justify-center text-[#FFFFFF]">
              <Settings className="w-5 h-5" aria-hidden="true" />
            </div>
            <div>
              <h1 className="text-lg font-bold text-[#141413]">Workspace Settings Center</h1>
              <p className="text-xs font-medium text-[#4A443A]">
                Configure discovery filters, LaTeX editor ergonomics, multilingual NLP, and backend telemetry.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Link
              href="/app"
              className="nb-btn bg-[#FFFFFF] hover:bg-[#EEE4D1] text-[#141413] py-1.5 px-3 text-xs"
            >
              <ArrowLeft className="w-3.5 h-3.5" /> Discovery Canvas
            </Link>
            <Link
              href="/split-academic-workspace"
              className="nb-btn nb-btn-primary py-1.5 px-3 text-xs"
            >
              Overleaf Workspace
            </Link>
          </div>
        </header>

        <main className="bg-[#EEE4D1] border-[3px] border-[#141413] rounded-[8px] shadow-[6px_6px_0_#141413] overflow-hidden">
          {ready && (
            <SettingsPanel
              key={initialTab}
              user={user}
              minCitations={settings.minCitations}
              openAccessOnly={settings.openAccessOnly}
              onUpdateFilters={(minCitations, openAccessOnly) => {
                void updateSettings({ minCitations, openAccessOnly });
              }}
              onLogout={() => {
                logoutUser();
                router.push("/login");
              }}
              initialTab={initialTab}
              isModal={false}
            />
          )}
        </main>
      </div>
    </div>
  );
}
