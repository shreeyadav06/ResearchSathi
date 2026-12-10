"use client";

import { create } from "zustand";
import { projectApi } from "@/services/projectApi";
import type { UserSettings } from "@/types/project";

export type { UserSettings };

const STORAGE_KEY = "rs_user_settings_v1";

export const DEFAULT_USER_SETTINGS: UserSettings = {
  minCitations: 0,
  openAccessOnly: false,
  defaultGraphLayout: "network",
  compactListDensity: false,
  reducedMotion: false,
  editorFontSize: 13,
  editorWordWrap: true,
  editorLineNumbers: true,
  editorTabSize: 2,
  autoCompile: true,
  defaultCitationStyle: "ieee",
  defaultTargetLanguage: "EN",
  sectionAwareRetrieval: true,
  showNliBadges: true,
  citationFormatOnCopy: "cite",
  zoteroUserId: "",
};

function sanitizeSettings(raw: Partial<UserSettings> | null | undefined): UserSettings {
  if (!raw || typeof raw !== "object") return { ...DEFAULT_USER_SETTINGS };
  const fontSizeNum = Number(raw.editorFontSize);
  const minCiteNum = Number(raw.minCitations);
  return {
    minCitations: Number.isFinite(minCiteNum)
      ? Math.max(0, Math.min(10000, Math.round(minCiteNum)))
      : DEFAULT_USER_SETTINGS.minCitations,
    openAccessOnly:
      typeof raw.openAccessOnly === "boolean" ? raw.openAccessOnly : DEFAULT_USER_SETTINGS.openAccessOnly,
    defaultGraphLayout:
      raw.defaultGraphLayout === "timeline" ? "timeline" : DEFAULT_USER_SETTINGS.defaultGraphLayout,
    compactListDensity:
      typeof raw.compactListDensity === "boolean"
        ? raw.compactListDensity
        : DEFAULT_USER_SETTINGS.compactListDensity,
    reducedMotion:
      typeof raw.reducedMotion === "boolean" ? raw.reducedMotion : DEFAULT_USER_SETTINGS.reducedMotion,
    editorFontSize: Number.isFinite(fontSizeNum)
      ? Math.max(12, Math.min(18, Math.round(fontSizeNum)))
      : DEFAULT_USER_SETTINGS.editorFontSize,
    editorWordWrap:
      typeof raw.editorWordWrap === "boolean" ? raw.editorWordWrap : DEFAULT_USER_SETTINGS.editorWordWrap,
    editorLineNumbers:
      typeof raw.editorLineNumbers === "boolean"
        ? raw.editorLineNumbers
        : DEFAULT_USER_SETTINGS.editorLineNumbers,
    editorTabSize: raw.editorTabSize === 4 ? 4 : 2,
    autoCompile: typeof raw.autoCompile === "boolean" ? raw.autoCompile : DEFAULT_USER_SETTINGS.autoCompile,
    defaultCitationStyle:
      raw.defaultCitationStyle === "apa7" ||
      raw.defaultCitationStyle === "acm" ||
      raw.defaultCitationStyle === "bibtex" ||
      raw.defaultCitationStyle === "ieee"
        ? raw.defaultCitationStyle
        : DEFAULT_USER_SETTINGS.defaultCitationStyle,
    defaultTargetLanguage:
      raw.defaultTargetLanguage === "FR" ||
      raw.defaultTargetLanguage === "DE" ||
      raw.defaultTargetLanguage === "ES" ||
      raw.defaultTargetLanguage === "ZH" ||
      raw.defaultTargetLanguage === "HI" ||
      raw.defaultTargetLanguage === "JA" ||
      raw.defaultTargetLanguage === "EN"
        ? raw.defaultTargetLanguage
        : DEFAULT_USER_SETTINGS.defaultTargetLanguage,
    sectionAwareRetrieval:
      typeof raw.sectionAwareRetrieval === "boolean"
        ? raw.sectionAwareRetrieval
        : DEFAULT_USER_SETTINGS.sectionAwareRetrieval,
    showNliBadges:
      typeof raw.showNliBadges === "boolean" ? raw.showNliBadges : DEFAULT_USER_SETTINGS.showNliBadges,
    citationFormatOnCopy:
      raw.citationFormatOnCopy === "bibtex" ||
      raw.citationFormatOnCopy === "apa" ||
      raw.citationFormatOnCopy === "cite"
        ? raw.citationFormatOnCopy
        : DEFAULT_USER_SETTINGS.citationFormatOnCopy,
    zoteroUserId:
      typeof raw.zoteroUserId === "string"
        ? raw.zoteroUserId.trim().slice(0, 64)
        : DEFAULT_USER_SETTINGS.zoteroUserId,
  };
}

function readLocalSettings(): UserSettings {
  if (typeof window === "undefined") return { ...DEFAULT_USER_SETTINGS };
  try {
    const stored = localStorage.getItem(STORAGE_KEY);
    if (!stored) return { ...DEFAULT_USER_SETTINGS };
    return sanitizeSettings(JSON.parse(stored) as Partial<UserSettings>);
  } catch {
    return { ...DEFAULT_USER_SETTINGS };
  }
}

function writeLocalSettings(settings: UserSettings): void {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
  } catch {
    // Ignore quota or storage restriction errors
  }
  applyDocumentPreferences(settings);
}

export function applyDocumentPreferences(settings: UserSettings): void {
  if (typeof document === "undefined") return;
  if (settings.reducedMotion) {
    document.documentElement.dataset.reducedMotion = "true";
  } else {
    delete document.documentElement.dataset.reducedMotion;
  }
}

interface SettingsState {
  settings: UserSettings;
  hydrated: boolean;
  syncing: boolean;
  lastSyncedAt: string | null;
  hydrateFromBackend: () => Promise<void>;
  updateSetting: <K extends keyof UserSettings>(key: K, value: UserSettings[K]) => Promise<void>;
  updateSettings: (patch: Partial<UserSettings>) => Promise<void>;
  importSettingsJson: (raw: unknown) => Promise<boolean>;
  resetSettings: () => Promise<void>;
}

const initialSettings = readLocalSettings();
if (typeof document !== "undefined") {
  applyDocumentPreferences(initialSettings);
}

export const useSettingsStore = create<SettingsState>((set, get) => ({
  settings: initialSettings,
  hydrated: false,
  syncing: false,
  lastSyncedAt: null,

  hydrateFromBackend: async () => {
    const local = readLocalSettings();
    applyDocumentPreferences(local);
    set({ settings: local });
    const remote = await projectApi.getUserSettings();
    if (remote) {
      const merged = sanitizeSettings({ ...local, ...remote });
      writeLocalSettings(merged);
      set({
        settings: merged,
        hydrated: true,
        lastSyncedAt: new Date().toISOString(),
      });
    } else {
      set({ hydrated: true });
    }
  },

  updateSetting: async (key, value) => {
    await get().updateSettings({ [key]: value } as Partial<UserSettings>);
  },

  updateSettings: async (patch) => {
    const next = sanitizeSettings({ ...get().settings, ...patch });
    writeLocalSettings(next);
    set({ settings: next, syncing: true });
    const saved = await projectApi.saveUserSettings(patch);
    if (saved) {
      const merged = sanitizeSettings({ ...next, ...saved });
      writeLocalSettings(merged);
      set({ settings: merged, syncing: false, lastSyncedAt: new Date().toISOString() });
    } else {
      set({ syncing: false });
    }
  },

  importSettingsJson: async (raw) => {
    if (!raw || typeof raw !== "object") return false;
    const candidate =
      "settings" in (raw as Record<string, unknown>) &&
      typeof (raw as Record<string, unknown>).settings === "object"
        ? ((raw as Record<string, unknown>).settings as Partial<UserSettings>)
        : (raw as Partial<UserSettings>);
    const next = sanitizeSettings(candidate);
    await get().updateSettings(next);
    return true;
  },

  resetSettings: async () => {
    const defaults = { ...DEFAULT_USER_SETTINGS };
    writeLocalSettings(defaults);
    set({ settings: defaults, syncing: true });
    await projectApi.resetUserSettings();
    set({ syncing: false, lastSyncedAt: new Date().toISOString() });
  },
}));
