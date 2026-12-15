"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Search, ArrowRight, Command, X } from "lucide-react";
import { getStoredUser, type User } from "@/lib/auth";

export interface CommandPaletteAction {
  id: string;
  label: string;
  category: string;
  keywords?: string;
  shortcut?: string;
  onRun: () => void;
}

interface CommandPaletteProps {
  extraActions?: CommandPaletteAction[];
}

export function CommandPalette({ extraActions = [] }: CommandPaletteProps) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [activeUser, setActiveUser] = useState<User | null>(null);
  const [query, setQuery] = useState("");
  const [activeIndex, setActiveIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && (e.key === "k" || e.key === "K")) {
        e.preventDefault();
        setOpen((prev) => !prev);
      } else if (e.key === "Escape" && open) {
        e.preventDefault();
        setOpen(false);
      }
    };
    const onExternalOpen = () => setOpen(true);
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("rs:open-command-palette", onExternalOpen);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("rs:open-command-palette", onExternalOpen);
    };
  }, [open]);

  useEffect(() => {
    if (open) {
      setActiveUser(getStoredUser());
      setQuery("");
      setActiveIndex(0);
      requestAnimationFrame(() => inputRef.current?.focus());
    }
  }, [open]);

  const allActions = useMemo<CommandPaletteAction[]>(() => {
    const isGuestUser = Boolean(activeUser?.isGuest || activeUser?.authProvider === "guest");
    const builtIn: CommandPaletteAction[] = [
      {
        id: "nav-app",
        label: "Go to Discovery Canvas & Citation Graph",
        category: "Navigation",
        keywords: "graph search papers home canvas",
        onRun: () => router.push("/app"),
      },
      {
        id: "nav-overleaf",
        label: "Open Overleaf IEEEtran LaTeX Studio",
        category: "Navigation",
        keywords: "latex editor pdf tectonic split workspace",
        onRun: () => router.push("/split-academic-workspace"),
      },
      {
        id: "nav-projects",
        label: "Open Workspaces & Projects Hub",
        category: "Navigation",
        keywords: "projects workspaces create switch",
        onRun: () => router.push("/projects"),
      },
      {
        id: "nav-settings",
        label: "Open Settings Center",
        category: "Navigation",
        keywords: "preferences settings editor font zotero telemetry cache",
        onRun: () => router.push("/settings"),
      },
      {
        id: "nav-corpus",
        label: "Open Multilingual Corpus Search",
        category: "Navigation",
        keywords: "corpus search matrix pdf indexed",
        onRun: () => router.push("/corpus-search"),
      },
      {
        id: "nav-eval",
        label: "View Cross-Lingual Model Evaluation",
        category: "Navigation",
        keywords: "benchmark metrics retrieval quantization xlmr",
        onRun: () => router.push("/cross-lingual-model-evaluation"),
      },
      {
        id: "nav-sessions",
        label: "View Copilot Session History",
        category: "Navigation",
        keywords: "chat history sessions resume",
        onRun: () => router.push("/session-history"),
      },
      {
        id: "nav-prisma",
        label: "Open PRISMA Extraction Tracker",
        category: "Navigation",
        keywords: "prisma review tasks screening",
        onRun: () => router.push("/extracted-prisma-tasks"),
      },
    ];
    if (!activeUser) {
      return [
        {
          id: "nav-login",
          label: "Sign In or Start Guest Session",
          category: "Account",
          keywords: "login signin auth guest",
          onRun: () => router.push("/login"),
        },
        {
          id: "nav-home",
          label: "Return to Home",
          category: "Navigation",
          keywords: "home landing",
          onRun: () => router.push("/"),
        },
      ];
    }
    const scopedBuiltIn = isGuestUser
      ? builtIn.filter((a) => a.id !== "nav-eval")
      : builtIn;
    return [...extraActions, ...scopedBuiltIn];
  }, [extraActions, router, activeUser]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return allActions;
    const tokens = q.split(/\s+/);
    return allActions.filter((a) => {
      const hay = `${a.label} ${a.category} ${a.keywords || ""}`.toLowerCase();
      return tokens.every((t) => hay.includes(t));
    });
  }, [allActions, query]);

  useEffect(() => {
    setActiveIndex(0);
  }, [query]);

  if (!open) return null;

  const execute = (action?: CommandPaletteAction) => {
    if (!action) return;
    setOpen(false);
    action.onRun();
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Workspace Command Palette"
      onClick={(e) => {
        if (e.target === e.currentTarget) setOpen(false);
      }}
      className="fixed inset-0 z-[90] bg-[#141413]/55 flex items-start justify-center pt-[12vh] px-4"
    >
      <div className="w-full max-w-xl bg-[#EEE4D1] border-[3px] border-[#141413] rounded-[8px] shadow-[8px_8px_0_#141413] overflow-hidden text-[#141413]">
        <div className="flex items-center gap-2.5 px-3.5 py-2.5 bg-[#FFFFFF] border-b-[2.5px] border-[#141413]">
          <Search className="w-4 h-4 text-[#C4452D] shrink-0" aria-hidden="true" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "ArrowDown") {
                e.preventDefault();
                setActiveIndex((i) => (filtered.length > 0 ? (i + 1) % filtered.length : 0));
              } else if (e.key === "ArrowUp") {
                e.preventDefault();
                setActiveIndex((i) =>
                  filtered.length > 0 ? (i - 1 + filtered.length) % filtered.length : 0
                );
              } else if (e.key === "Enter") {
                e.preventDefault();
                execute(filtered[activeIndex] || filtered[0]);
              }
            }}
            placeholder="Type a page or workspace command (Ctrl+K)..."
            aria-label="Command palette search"
            className="flex-1 bg-transparent text-xs font-bold text-[#141413] outline-none placeholder:text-[#4A443A]"
          />
          <button
            type="button"
            onClick={() => setOpen(false)}
            aria-label="Close command palette"
            className="nb-icon-btn p-1"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>

        <div role="listbox" aria-label="Available commands" className="max-h-72 overflow-y-auto p-2 flex flex-col gap-1">
          {filtered.length === 0 ? (
            <div className="px-3 py-6 text-center text-xs font-semibold text-[#4A443A]">
              No matching commands for &ldquo;{query.trim()}&rdquo;.
            </div>
          ) : (
            filtered.map((item, idx) => {
              const selected = idx === activeIndex;
              return (
                <button
                  key={item.id}
                  type="button"
                  role="option"
                  aria-selected={selected}
                  onMouseEnter={() => setActiveIndex(idx)}
                  onClick={() => execute(item)}
                  className={`w-full flex items-center justify-between gap-3 px-3 py-2 rounded-[5px] border-2 text-left text-xs transition-colors ${
                    selected
                      ? "bg-[#FFFFFF] border-[#141413] shadow-[2px_2px_0_#141413]"
                      : "border-transparent hover:bg-[#FFFFFF]/60"
                  }`}
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="px-1.5 py-0.5 rounded-[3px] bg-[#D9C9A5] border border-[#141413] text-[10px] font-bold shrink-0">
                      {item.category}
                    </span>
                    <span className="font-bold truncate">{item.label}</span>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    {item.shortcut && (
                      <kbd className="px-1.5 py-0.5 bg-[#EEE4D1] border border-[#141413] rounded-[3px] text-[10px] font-bold">
                        {item.shortcut}
                      </kbd>
                    )}
                    <ArrowRight className="w-3.5 h-3.5 text-[#4A443A]" aria-hidden="true" />
                  </div>
                </button>
              );
            })
          )}
        </div>

        <div className="px-3.5 py-1.5 border-t-2 border-[#141413] bg-[#FFFFFF] flex items-center justify-between text-[10.5px] font-semibold text-[#4A443A]">
          <span className="inline-flex items-center gap-1">
            <Command className="w-3 h-3" aria-hidden="true" /> Navigate with Up/Down + Enter
          </span>
          <span>Esc to close</span>
        </div>
      </div>
    </div>
  );
}
