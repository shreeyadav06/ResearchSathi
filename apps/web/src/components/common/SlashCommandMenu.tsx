"use client";

import React, { useState } from "react";
import {
  FileText,
  Search,
  FileCode2,
  Upload,
  Wand2,
  Maximize2,
  Quote,
  BookCheck,
} from "lucide-react";
import {
  SlashCommandDef,
  SlashCommandId,
  formatSlashCommandInsertion,
  getSlashFilterState,
} from "@/utils/slashCommands";

export function useSlashCommandInput({
  input,
  setInput,
  commands,
  inputRef,
  onTriggerUploadPdf,
}: {
  input: string;
  setInput: React.Dispatch<React.SetStateAction<string>>;
  commands: SlashCommandDef[];
  inputRef: React.RefObject<HTMLInputElement | null>;
  onTriggerUploadPdf: () => void;
}) {
  const [slashIndex, setSlashIndex] = useState(0);
  const [menuDismissed, setMenuDismissed] = useState(false);

  const slashState = getSlashFilterState(input, commands);
  const isSlashMenuOpen = slashState.isOpen && !menuDismissed && slashState.matches.length > 0;
  const clampedIndex = Math.min(slashIndex, Math.max(0, slashState.matches.length - 1));

  const handleInputChange = (nextVal: string) => {
    setInput(nextVal);
    setSlashIndex(0);
    setMenuDismissed(false);
  };

  const focusComposer = () => {
    requestAnimationFrame(() => {
      const el = inputRef.current;
      if (!el) return;
      el.focus();
      const len = el.value.length;
      el.setSelectionRange(len, len);
    });
  };

  const handleSelectCommand = (cmd: SlashCommandDef) => {
    setSlashIndex(0);
    setMenuDismissed(false);
    if (cmd.id === "Upload Reference PDF") {
      setInput("");
      onTriggerUploadPdf();
      return;
    }
    setInput(formatSlashCommandInsertion(cmd));
    focusComposer();
  };

  const handleToggleSlashTrigger = () => {
    if (isSlashMenuOpen) {
      setMenuDismissed(true);
      return;
    }
    setInput("/");
    setSlashIndex(0);
    setMenuDismissed(false);
    focusComposer();
  };

  const handleInputKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (!isSlashMenuOpen) return;
    const count = slashState.matches.length;
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setSlashIndex((prev) => (prev + 1) % count);
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setSlashIndex((prev) => (prev - 1 + count) % count);
    } else if (e.key === "Tab") {
      e.preventDefault();
      const target = slashState.matches[clampedIndex];
      if (target) handleSelectCommand(target);
    } else if (e.key === "Enter") {
      e.preventDefault();
      const target = slashState.matches[clampedIndex];
      if (target) handleSelectCommand(target);
    } else if (e.key === "Escape") {
      e.preventDefault();
      setMenuDismissed(true);
    }
  };

  return {
    isSlashMenuOpen,
    slashMatches: slashState.matches,
    activeCommand: slashState.activeCommand,
    activeIndex: clampedIndex,
    setActiveIndex: setSlashIndex,
    handleInputChange,
    handleInputKeyDown,
    handleSelectCommand,
    handleToggleSlashTrigger,
    focusComposer,
  };
}

interface SlashCommandMenuProps {
  commands: SlashCommandDef[];
  activeIndex: number;
  variant: "overleaf" | "drawer";
  onSelect: (cmd: SlashCommandDef) => void;
  onHover: (idx: number) => void;
}

const COMMAND_ICONS: Record<SlashCommandId, React.ReactNode> = {
  Summarize: <FileText size={13} />,
  "Scrape Papers": <Search size={13} />,
  "Write Paper": <FileCode2 size={13} />,
  "Upload Reference PDF": <Upload size={13} />,
  rewrite: <Wand2 size={13} />,
  expand: <Maximize2 size={13} />,
  cite: <Quote size={13} />,
  "generate-report": <BookCheck size={13} />,
};

export const SlashCommandMenu: React.FC<SlashCommandMenuProps> = ({
  commands,
  activeIndex,
  variant,
  onSelect,
  onHover,
}) => {
  if (!commands || commands.length === 0) return null;

  if (variant === "overleaf") {
    return (
      <div
        className="ol-slash-popover"
        role="listbox"
        aria-label="Slash commands"
      >
        <div className="ol-slash-header">
          <span>Slash commands</span>
          <span className="ol-slash-kbd-hint">Up/Down · Enter · Esc</span>
        </div>
        <div className="ol-slash-list">
          {commands.map((cmd, idx) => {
            const isActive = idx === activeIndex;
            return (
              <button
                key={cmd.id}
                type="button"
                role="option"
                aria-selected={isActive}
                onMouseDown={(e) => {
                  e.preventDefault();
                  onSelect(cmd);
                }}
                onMouseEnter={() => onHover(idx)}
                className={`ol-slash-item ${isActive ? "active" : ""}`}
              >
                <span className="ol-slash-icon">{COMMAND_ICONS[cmd.id]}</span>
                <span className="ol-slash-body">
                  <span className="ol-slash-top">
                    <span className="ol-slash-cmd">{cmd.command}</span>
                    <span className="ol-slash-arg">{cmd.argHint}</span>
                  </span>
                  <span className="ol-slash-desc">{cmd.description}</span>
                </span>
              </button>
            );
          })}
        </div>
      </div>
    );
  }

  return (
    <div
      role="listbox"
      aria-label="Slash commands"
      className="absolute bottom-full left-3 right-3 mb-2 rounded-xl bg-white border border-gray-200 shadow-lg overflow-hidden z-40"
    >
      <div className="px-3 py-1.5 bg-stone-50 border-b border-gray-100 flex items-center justify-between text-[10px] text-gray-500">
        <span className="font-semibold text-gray-700">Slash commands</span>
        <span>Up/Down · Enter · Esc</span>
      </div>
      <div className="max-h-60 overflow-y-auto py-1">
        {commands.map((cmd, idx) => {
          const isActive = idx === activeIndex;
          return (
            <button
              key={cmd.id}
              type="button"
              role="option"
              aria-selected={isActive}
              onMouseDown={(e) => {
                e.preventDefault();
                onSelect(cmd);
              }}
              onMouseEnter={() => onHover(idx)}
              className={`w-full px-3 py-2 flex items-start gap-2.5 text-left transition-colors ${
                isActive
                  ? "bg-teal-50/90 text-teal-950"
                  : "text-gray-700 hover:bg-stone-50"
              }`}
            >
              <span
                className={`mt-0.5 shrink-0 ${
                  isActive ? "text-teal-700" : "text-gray-500"
                }`}
              >
                {COMMAND_ICONS[cmd.id]}
              </span>
              <span className="min-w-0 flex-1">
                <span className="flex items-center gap-1.5 flex-wrap">
                  <span className="font-mono text-[11px] font-semibold text-teal-800">
                    {cmd.command}
                  </span>
                  <span className="text-[10px] text-gray-400 truncate">
                    {cmd.argHint}
                  </span>
                </span>
                <span className="block text-[10.5px] text-gray-500 leading-snug mt-0.5">
                  {cmd.description}
                </span>
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
};
