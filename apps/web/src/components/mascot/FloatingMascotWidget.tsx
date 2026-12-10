"use client";

import React, { useEffect, useLayoutEffect, useState, useCallback, useRef } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { X, Minus, MessageSquare, Compass, FileCode2, FolderOpen, GripVertical } from "lucide-react";
import { Mascot, type MascotState } from "./Mascot";
import { subscribeMascotState } from "./mascotEvents";

const MINIMIZED_KEY = "rs_mascot_minimized_v1";
const VISITED_KEY = "rs_mascot_visited_v1";
const POSITION_KEY = "rs_mascot_pos_v1";

interface WidgetPos {
  x: number;
  y: number;
}

function getContextualTip(pathname: string, state: MascotState): string {
  if (state === "thinking" || state === "loading") {
    return "Scanning papers and grounding citations...";
  }
  if (state === "reading") {
    return "Reading extracted sections & tables.";
  }
  if (state === "celebrating") {
    return "Done! Manuscript & workspace updated.";
  }
  if (state === "error") {
    return "Hmm, hit a snag. Check the error banner or retry.";
  }
  if (pathname.startsWith("/split")) {
    return "Need help rewriting a LaTeX header or section?";
  }
  if (pathname.startsWith("/app")) {
    return "Need help finding papers or tracing citations?";
  }
  if (pathname.startsWith("/projects")) {
    return "Pick a workspace or spin up a fresh IEEE draft.";
  }
  return "Need help finding papers?";
}

export const FloatingMascotWidget: React.FC = () => {
  const pathname = usePathname() || "/";
  const [minimized, setMinimized] = useState<boolean>(false);
  const [expanded, setExpanded] = useState<boolean>(false);
  const [bubbleOpen, setBubbleOpen] = useState<boolean>(true);
  const [mascotState, setMascotState] = useState<MascotState>("idle");
  const [customTip, setCustomTip] = useState<string | null>(null);
  const [quickPrompt, setQuickPrompt] = useState<string>("");
  const [quickAnswer, setQuickAnswer] = useState<string>("");
  const [position, setPosition] = useState<WidgetPos | null>(null);
  const [isDragging, setIsDragging] = useState<boolean>(false);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const dragStartRef = useRef<{ ptrX: number; ptrY: number; origX: number; origY: number; width: number; height: number } | null>(null);
  const didDragRef = useRef<boolean>(false);
  const anchorBottomRightRef = useRef<{ right: number; bottom: number } | null>(null);

  const clampPosition = useCallback((x: number, y: number, width: number, height: number): WidgetPos => {
    if (typeof window === "undefined") return { x, y };
    const maxX = Math.max(8, window.innerWidth - width - 8);
    const maxY = Math.max(8, window.innerHeight - height - 8);
    return {
      x: Math.round(Math.min(Math.max(8, x), maxX)),
      y: Math.round(Math.min(Math.max(8, y), maxY)),
    };
  }, []);

  useEffect(() => {
    try {
      const savedMin = localStorage.getItem(MINIMIZED_KEY);
      if (savedMin === "1") {
        setMinimized(true);
      }
      const savedPos = localStorage.getItem(POSITION_KEY);
      if (savedPos) {
        const parsed = JSON.parse(savedPos);
        if (parsed && typeof parsed.x === "number" && typeof parsed.y === "number") {
          setPosition(clampPosition(parsed.x, parsed.y, 180, 120));
        }
      }
      const visited = localStorage.getItem(VISITED_KEY);
      if (!visited) {
        localStorage.setItem(VISITED_KEY, "1");
        setMascotState("waving");
        setCustomTip("Hi! Ready to explore papers together?");
        timerRef.current = setTimeout(() => {
          setMascotState("idle");
          setCustomTip(null);
        }, 4200);
      }
    } catch {
      // Ignore storage unavailability
    }

    const unsub = subscribeMascotState((detail) => {
      if (timerRef.current) clearTimeout(timerRef.current);
      setMascotState(detail.state);
      if (detail.tip) {
        setCustomTip(detail.tip);
        setBubbleOpen(true);
      }
      if (detail.durationMs && detail.durationMs > 0) {
        timerRef.current = setTimeout(() => {
          setMascotState("idle");
          setCustomTip(null);
        }, detail.durationMs);
      }
    });

    return () => {
      unsub();
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, [clampPosition]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && expanded) {
        setExpanded(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [expanded]);

  const startDrag = useCallback((e: React.PointerEvent) => {
    if (e.button !== 0 && e.pointerType === "mouse") return;
    const el = panelRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    didDragRef.current = false;
    dragStartRef.current = {
      ptrX: e.clientX,
      ptrY: e.clientY,
      origX: rect.left,
      origY: rect.top,
      width: rect.width,
      height: rect.height,
    };
    setIsDragging(true);
  }, []);

  useEffect(() => {
    if (!isDragging) return;

    const onPointerMove = (e: PointerEvent) => {
      const start = dragStartRef.current;
      if (!start) return;
      const dx = e.clientX - start.ptrX;
      const dy = e.clientY - start.ptrY;
      if (!didDragRef.current && Math.hypot(dx, dy) < 5) return;
      didDragRef.current = true;
      const next = clampPosition(start.origX + dx, start.origY + dy, start.width, start.height);
      setPosition(next);
    };

    const onPointerUp = () => {
      setIsDragging(false);
      if (didDragRef.current) {
        setPosition((curr) => {
          if (curr) {
            try {
              localStorage.setItem(POSITION_KEY, JSON.stringify(curr));
            } catch {}
          }
          return curr;
        });
      }
      dragStartRef.current = null;
    };

    window.addEventListener("pointermove", onPointerMove);
    window.addEventListener("pointerup", onPointerUp);
    window.addEventListener("pointercancel", onPointerUp);
    return () => {
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("pointerup", onPointerUp);
      window.removeEventListener("pointercancel", onPointerUp);
    };
  }, [isDragging, clampPosition]);

  useLayoutEffect(() => {
    if (!position) return;
    const el = panelRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    let targetX = position.x;
    let targetY = position.y;
    if (!minimized && anchorBottomRightRef.current) {
      targetX = anchorBottomRightRef.current.right - rect.width;
      targetY = anchorBottomRightRef.current.bottom - rect.height;
      anchorBottomRightRef.current = null;
    }
    const clamped = clampPosition(targetX, targetY, rect.width, rect.height);
    if (clamped.x !== position.x || clamped.y !== position.y) {
      setPosition(clamped);
      try {
        localStorage.setItem(POSITION_KEY, JSON.stringify(clamped));
      } catch {}
    }
  }, [position, minimized, expanded, bubbleOpen, customTip, clampPosition]);

  useEffect(() => {
    if (!position) return;
    const onResize = () => {
      const rect = panelRef.current?.getBoundingClientRect();
      setPosition((curr) => (curr ? clampPosition(curr.x, curr.y, rect?.width || 160, rect?.height || 100) : null));
    };
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, [position, clampPosition]);

  const resetPosition = useCallback(() => {
    setPosition(null);
    try {
      localStorage.removeItem(POSITION_KEY);
    } catch {}
  }, []);

  const handleMinimize = useCallback(() => {
    if (position && panelRef.current) {
      const rect = panelRef.current.getBoundingClientRect();
      const nextPos = clampPosition(rect.right - 48, rect.bottom - 48, 48, 48);
      setPosition(nextPos);
      try {
        localStorage.setItem(POSITION_KEY, JSON.stringify(nextPos));
      } catch {}
    }
    setExpanded(false);
    setMinimized(true);
    try {
      localStorage.setItem(MINIMIZED_KEY, "1");
    } catch {}
  }, [position, clampPosition]);

  const handleRestore = useCallback(() => {
    if (position) {
      anchorBottomRightRef.current = {
        right: position.x + 48,
        bottom: position.y + 48,
      };
    }
    setMinimized(false);
    setMascotState("waving");
    setBubbleOpen(true);
    try {
      localStorage.setItem(MINIMIZED_KEY, "0");
    } catch {}
    if (timerRef.current) clearTimeout(timerRef.current);
    timerRef.current = setTimeout(() => setMascotState("idle"), 2600);
  }, [position]);

  const handleQuickSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const q = quickPrompt.trim();
    if (!q) return;

    if (pathname.startsWith("/split")) {
      window.dispatchEvent(new CustomEvent("rs:ask-copilot", { detail: { text: q, title: "Companion" } }));
      setQuickAnswer("Sent to ResearchSathi Copilot in your workspace.");
      setQuickPrompt("");
      return;
    }

    setQuickAnswer(
      `Open the Discovery Canvas to search "${q}", or launch IEEEtran TeX IDE to synthesize a cited draft.`
    );
    setQuickPrompt("");
  };

  // Position left on split LaTeX IDE so we never overlap Copilot chat input on bottom-right
  const isSplitWorkspace = pathname.startsWith("/split");
  const isLeftSide =
    position !== null
      ? typeof window !== "undefined" && position.x < window.innerWidth / 2
      : isSplitWorkspace;
  const posClass = position
    ? isLeftSide
      ? "items-start"
      : "items-end"
    : isSplitWorkspace
    ? "left-4 bottom-12 items-start"
    : "right-3 bottom-3 sm:right-6 sm:bottom-5 items-end";
  const posStyle: React.CSSProperties | undefined = position
    ? { left: `${position.x}px`, top: `${position.y}px`, touchAction: "none" }
    : undefined;

  const tipText = customTip || getContextualTip(pathname, mascotState);

  if (minimized) {
    return (
      <div
        ref={panelRef}
        style={posStyle}
        className={`fixed z-40 flex flex-col max-w-[calc(100vw-16px)] ${posClass}`}
        data-testid="floating-mascot-widget"
      >
        <button
          type="button"
          onPointerDown={startDrag}
          onDoubleClick={resetPosition}
          onClick={() => {
            if (didDragRef.current) {
              didDragRef.current = false;
              return;
            }
            handleRestore();
          }}
          data-testid="mascot-restore-btn"
          title="Open ResearchSathi Companion (drag to move, double-click to reset)"
          aria-label="Open ResearchSathi Panda Companion"
          className="nb-btn nb-btn-surface w-12 h-12 p-0 flex items-center justify-center cursor-grab active:cursor-grabbing touch-none"
        >
          <Mascot variant="logo" size={32} decorative />
        </button>
      </div>
    );
  }

  return (
    <div
      ref={panelRef}
      style={posStyle}
      className={`fixed z-40 flex flex-col gap-2.5 pointer-events-none ${posClass}`}
      data-testid="floating-mascot-widget"
    >
      {/* Expanded Help & Quick Navigation Drawer */}
      {expanded && (
        <section
          role="dialog"
          aria-label="ResearchSathi Companion Helper"
          data-testid="mascot-helper-panel"
          className="pointer-events-auto w-[290px] sm:w-[320px] bg-[#EEE4D1] text-[#141413] border-[3px] border-[#141413] shadow-[5px_5px_0_#141413] rounded-[6px] p-3.5 space-y-3"
        >
          <div
            onPointerDown={startDrag}
            className="flex items-center justify-between gap-2 pb-2 border-b-[2px] border-[#141413] cursor-grab active:cursor-grabbing touch-none"
            title="Drag to move Companion"
          >
            <div className="flex items-center gap-2">
              <GripVertical size={13} className="text-[#4A443A]" />
              <Mascot variant="logo" size={28} decorative />
              <span className="font-extrabold text-xs uppercase tracking-wider text-[#141413]">
                Research Companion
              </span>
            </div>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={handleMinimize}
                aria-label="Minimize companion widget"
                data-testid="mascot-minimize-btn"
                className="nb-icon-btn w-7 h-7 flex items-center justify-center"
                title="Minimize"
              >
                <Minus size={14} />
              </button>
              <button
                type="button"
                onClick={() => setExpanded(false)}
                aria-label="Close companion helper"
                className="nb-icon-btn w-7 h-7 flex items-center justify-center"
                title="Close"
              >
                <X size={14} />
              </button>
            </div>
          </div>

          <p className="text-xs font-semibold leading-snug text-[#141413] bg-[#FFFFFF] border-[2px] border-[#141413] rounded-[4px] p-2.5">
            {tipText}
          </p>

          <div className="grid grid-cols-1 gap-1.5">
            <Link
              href="/app"
              onClick={() => setExpanded(false)}
              className="nb-btn nb-btn-surface px-2.5 py-2 text-xs font-bold flex items-center gap-2 text-left"
            >
              <Compass size={14} />
              <span>Discovery Canvas &amp; Citation Graph</span>
            </Link>
            <Link
              href="/split-academic-workspace"
              onClick={() => setExpanded(false)}
              className="nb-btn nb-btn-surface px-2.5 py-2 text-xs font-bold flex items-center gap-2 text-left"
            >
              <FileCode2 size={14} />
              <span>IEEEtran LaTeX Studio &amp; Copilot</span>
            </Link>
            <Link
              href="/projects"
              onClick={() => setExpanded(false)}
              className="nb-btn nb-btn-surface px-2.5 py-2 text-xs font-bold flex items-center gap-2 text-left"
            >
              <FolderOpen size={14} />
              <span>Workspaces Hub</span>
            </Link>
          </div>

          <form onSubmit={handleQuickSubmit} className="flex items-center gap-1.5">
            <input
              type="text"
              value={quickPrompt}
              onChange={(e) => setQuickPrompt(e.target.value)}
              placeholder={pathname.startsWith("/split") ? "Send prompt to Copilot..." : "Ask where to start..."}
              aria-label="Companion quick question"
              className="nb-input flex-1 px-2.5 py-1.5 text-xs bg-[#FFFFFF] text-[#141413]"
            />
            <button
              type="submit"
              className="nb-btn nb-btn-primary px-2.5 py-1.5 text-xs font-bold flex items-center gap-1"
              aria-label="Send companion prompt"
            >
              <MessageSquare size={12} />
              <span>Go</span>
            </button>
          </form>

          {quickAnswer && (
            <div className="text-[11.5px] font-semibold text-[#141413] bg-[#FFFFFF] border-[2px] border-[#141413] rounded-[4px] p-2">
              {quickAnswer}
            </div>
          )}
        </section>
      )}

      {/* Contextual Speech Bubble */}
      {!expanded && bubbleOpen && (
        <div
          data-testid="mascot-speech-bubble"
          className="hidden sm:block pointer-events-auto relative max-w-[220px] sm:max-w-[248px] bg-[#FFFFFF] text-[#141413] border-[2.5px] border-[#141413] shadow-[3px_3px_0_#141413] rounded-[6px] px-3 py-2 pr-7 text-xs font-bold leading-snug"
        >
          <span>{tipText}</span>
          <button
            type="button"
            onClick={() => setBubbleOpen(false)}
            aria-label="Dismiss mascot tip"
            className="absolute top-1.5 right-1.5 w-5 h-5 flex items-center justify-center rounded-[3px] text-[#141413] hover:bg-[#EEE4D1] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#C4452D]"
          >
            <X size={12} />
          </button>
        </div>
      )}

      {/* Medallion Launcher Row */}
      <div className="pointer-events-auto flex items-end gap-2">
        <button
          type="button"
          onPointerDown={startDrag}
          onDoubleClick={resetPosition}
          aria-label="Move companion"
          data-testid="mascot-move-btn"
          title="Drag to move (double-click to reset)"
          className="nb-icon-btn w-7 h-7 flex items-center justify-center bg-[#EEE4D1] text-[#141413] cursor-grab active:cursor-grabbing touch-none"
        >
          <GripVertical size={13} />
        </button>
        <button
          type="button"
          onClick={handleMinimize}
          aria-label="Minimize companion"
          data-testid="mascot-quick-minimize"
          title="Minimize companion"
          className="hidden sm:flex nb-icon-btn w-7 h-7 items-center justify-center bg-[#EEE4D1] text-[#141413]"
        >
          <Minus size={13} />
        </button>

        <button
          type="button"
          onPointerDown={startDrag}
          onClick={() => {
            if (didDragRef.current) {
              didDragRef.current = false;
              return;
            }
            setExpanded((v) => !v);
            setBubbleOpen(false);
          }}
          aria-expanded={expanded}
          aria-label={expanded ? "Close ResearchSathi companion helper" : "Open ResearchSathi companion helper"}
          data-testid="floating-mascot-trigger"
          className="group relative flex items-center justify-center w-[64px] h-[64px] md:w-[104px] md:h-[104px] rounded-full bg-[#EEE4D1] border-[3px] border-[#141413] shadow-[4px_4px_0_#141413] hover:translate-x-[-1px] hover:translate-y-[-1px] hover:shadow-[6px_6px_0_#141413] active:translate-x-[2px] active:translate-y-[2px] active:shadow-[2px_2px_0_#141413] transition-transform duration-150 focus-visible:outline focus-visible:outline-[3px] focus-visible:outline-offset-2 focus-visible:outline-[#C4452D] cursor-grab active:cursor-grabbing touch-none overflow-visible"
        >
          <span className="w-[54px] h-[54px] md:w-[92px] md:h-[92px] flex items-center justify-center">
            <Mascot variant="full" state={mascotState} size="auto" className="w-full h-full" decorative />
          </span>
        </button>
      </div>
    </div>
  );
};
