export type SlashCommandId =
  | "Summarize"
  | "Scrape Papers"
  | "Write Paper"
  | "Upload Reference PDF"
  | "rewrite"
  | "expand"
  | "cite"
  | "generate-report";

export interface SlashCommandDef {
  id: SlashCommandId;
  command: string;
  description: string;
  argHint: string;
  defaultPromptArg?: string;
  category: "Research" | "Manuscript";
}

export const ALL_SLASH_COMMANDS: SlashCommandDef[] = [
  {
    id: "Summarize",
    command: "/Summarize",
    description: "Summarize findings, methods, and citations across selected papers",
    argHint: "[focus topic]",
    category: "Research",
  },
  {
    id: "Scrape Papers",
    command: "/Scrape Papers",
    description: "Search and import live papers from arXiv, OpenAlex, and Semantic Scholar",
    argHint: "<topic or author>",
    category: "Research",
  },
  {
    id: "Write Paper",
    command: "/Write Paper",
    description: "Draft a grounded IEEEtran research paper from your references",
    argHint: "<research topic>",
    category: "Research",
  },
  {
    id: "Upload Reference PDF",
    command: "/Upload Reference PDF",
    description: "Upload local PDF files into Project References and refs.bib",
    argHint: "opens file picker",
    category: "Research",
  },
  {
    id: "rewrite",
    command: "/rewrite",
    description: "Rewrite title, abstract, section, or selected LaTeX passage",
    argHint: "<target or instruction>",
    defaultPromptArg: "the selected section with citations",
    category: "Manuscript",
  },
  {
    id: "expand",
    command: "/expand",
    description: "Expand methodology, analysis, or empirical findings with evidence",
    argHint: "<section or instruction>",
    defaultPromptArg: "the empirical methodology and results",
    category: "Manuscript",
  },
  {
    id: "cite",
    command: "/cite",
    description: "Insert verified BibTeX citations into a section or selection",
    argHint: "<section or claim>",
    defaultPromptArg: "relevant papers for this paragraph",
    category: "Manuscript",
  },
  {
    id: "generate-report",
    command: "/generate-report",
    description: "Synthesize a full grounded IMRaD manuscript with citations",
    argHint: "[instructions]",
    defaultPromptArg: "synthesize complete grounded IMRaD manuscript",
    category: "Manuscript",
  },
];

const DRAWER_COMMAND_IDS = new Set<SlashCommandId>([
  "Summarize",
  "Scrape Papers",
  "Write Paper",
  "Upload Reference PDF",
]);

export const OVERLEAF_SLASH_COMMANDS: SlashCommandDef[] = ALL_SLASH_COMMANDS;

export const DRAWER_SLASH_COMMANDS: SlashCommandDef[] = ALL_SLASH_COMMANDS.filter((c) =>
  DRAWER_COMMAND_IDS.has(c.id)
);

export interface SlashFilterState {
  isOpen: boolean;
  matches: SlashCommandDef[];
  activeCommand: SlashCommandDef | null;
  query: string;
}

function escapeRegex(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function sortLongestFirst(commands: SlashCommandDef[]): SlashCommandDef[] {
  return [...commands].sort((a, b) => b.command.length - a.command.length);
}

/**
 * Computes autocomplete popup visibility and active trailing-prompt mode for a composer value.
 * Once a complete `/command ` (with space) is present, the menu closes so the user can type their
 * prompt ahead of the command and submit normally with Enter.
 */
export function getSlashFilterState(
  rawInput: string,
  allowedCommands: SlashCommandDef[]
): SlashFilterState {
  const trimmedStart = (rawInput || "").trimStart();
  if (!trimmedStart.startsWith("/")) {
    return { isOpen: false, matches: [], activeCommand: null, query: "" };
  }

  for (const cmd of sortLongestFirst(allowedCommands)) {
    const completeWithSpace = new RegExp(`^${escapeRegex(cmd.command)}\\s+`, "i");
    if (completeWithSpace.test(trimmedStart)) {
      return {
        isOpen: false,
        matches: [],
        activeCommand: cmd,
        query: trimmedStart.slice(cmd.command.length).trim(),
      };
    }
  }

  const rawToken = trimmedStart.slice(1).toLowerCase();
  const compactToken = rawToken.replace(/\s+/g, "");

  const scored = allowedCommands
    .map((cmd, order) => {
      const cmdBody = cmd.command.slice(1).toLowerCase();
      const compactBody = cmdBody.replace(/\s+/g, "");
      if (!rawToken) return { cmd, score: 0, order };
      if (cmdBody.startsWith(rawToken) || compactBody.startsWith(compactToken)) {
        return { cmd, score: 0, order };
      }
      if (
        cmdBody.includes(rawToken) ||
        compactBody.includes(compactToken) ||
        cmd.description.toLowerCase().includes(rawToken)
      ) {
        return { cmd, score: 1, order };
      }
      return null;
    })
    .filter((entry): entry is { cmd: SlashCommandDef; score: number; order: number } => entry !== null)
    .sort((a, b) => a.score - b.score || a.order - b.order)
    .map((entry) => entry.cmd);

  return {
    isOpen: scored.length > 0,
    matches: scored,
    activeCommand: null,
    query: rawToken,
  };
}

export function formatSlashCommandInsertion(cmd: SlashCommandDef): string {
  return `${cmd.command} `;
}

export type ResolvedSlashSubmission =
  | { kind: "upload_pdf"; command: SlashCommandDef }
  | { kind: "open_scrape"; command: SlashCommandDef }
  | { kind: "scrape"; command: SlashCommandDef; query: string }
  | { kind: "prompt"; command: SlashCommandDef; promptText: string }
  | { kind: "raw"; promptText: string };

/**
 * Resolves any submitted chat input starting with `/` into either a direct UI action
 * (Upload PDF / open Scraper / live Scrape query) or the clean normalized prompt text.
 */
export function resolveSlashSubmission(
  rawInput: string,
  allowedCommands: SlashCommandDef[]
): ResolvedSlashSubmission {
  const trimmed = (rawInput || "").trim();
  if (!trimmed.startsWith("/")) {
    return { kind: "raw", promptText: trimmed };
  }

  for (const cmd of sortLongestFirst(allowedCommands)) {
    const match = trimmed.match(new RegExp(`^${escapeRegex(cmd.command)}(?:\\s+([\\s\\S]*))?$`, "i"));
    if (!match) continue;
    const arg = (match[1] || "").trim();

    if (cmd.id === "Upload Reference PDF") {
      return { kind: "upload_pdf", command: cmd };
    }
    if (cmd.id === "Scrape Papers") {
      return arg ? { kind: "scrape", command: cmd, query: arg } : { kind: "open_scrape", command: cmd };
    }
    if (cmd.id === "Summarize") {
      return {
        kind: "prompt",
        command: cmd,
        promptText: arg
          ? `Summarize key findings, methods, and citations across my selected reference papers focusing on: ${arg}`
          : "Summarize key findings, methods, and citations across my selected reference papers",
      };
    }
    if (cmd.id === "Write Paper") {
      return {
        kind: "prompt",
        command: cmd,
        promptText: arg
          ? `Write a research paper on ${arg} using my indexed reference papers`
          : "Write a research paper using my uploaded and scraped reference papers",
      };
    }

    const effectiveArg = arg || cmd.defaultPromptArg || "";
    return {
      kind: "prompt",
      command: cmd,
      promptText: effectiveArg ? `${cmd.command} ${effectiveArg}` : cmd.command,
    };
  }

  return { kind: "raw", promptText: trimmed };
}
