"use client";

import React from "react";

interface FormattedMarkdownProps {
  text: string;
  variant?: "default" | "overleaf";
  className?: string;
}

function isSafeHref(url: string): boolean {
  const trimmed = url.trim();
  return /^https?:\/\//i.test(trimmed) || (trimmed.startsWith("/") && !trimmed.startsWith("//"));
}

function renderInline(line: string, keyPrefix: string, variant: "default" | "overleaf"): React.ReactNode {
  const parts: React.ReactNode[] = [];
  const regex = /(\[[^\]]+\]\([^)]+\)|\*\*[\s\S]+?\*\*|`[^`]+`|\*[^*\n]+\*)/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;

  while ((match = regex.exec(line)) !== null) {
    if (match.index > lastIndex) {
      parts.push(line.slice(lastIndex, match.index));
    }
    const token = match[0];
    const keyBase = `${keyPrefix}-${match.index}`;

    if (token.startsWith("[") && token.includes("](") && token.endsWith(")")) {
      const mLink = token.match(/^\[(.*?)\]\((.*?)\)$/);
      if (mLink && isSafeHref(mLink[2])) {
        parts.push(
          <a
            key={`a-${keyBase}`}
            href={mLink[2].trim()}
            target="_blank"
            rel="noopener noreferrer"
            className={`underline break-all hover:opacity-80 ${variant === "overleaf" ? "ol-md-link" : ""}`.trim()}
            onClick={(e) => e.stopPropagation()}
          >
            {mLink[1]}
          </a>
        );
      } else {
        parts.push(mLink ? mLink[1] : token);
      }
    } else if (token.startsWith("**") && token.endsWith("**") && token.length > 4) {
      parts.push(
        <strong
          key={`b-${keyBase}`}
          className="font-semibold text-current"
          style={variant === "overleaf" ? { color: "inherit" } : undefined}
        >
          {token.slice(2, -2)}
        </strong>
      );
    } else if (token.startsWith("`") && token.endsWith("`") && token.length > 2) {
      const inner = token.slice(1, -1);
      if (/^\/(?:[A-Za-z][A-Za-z0-9\- ]*)?$/.test(inner)) {
        parts.push(
          <span
            key={`cmd-${keyBase}`}
            className="font-mono font-semibold"
            style={{ color: "#ea580c" }}
          >
            {inner}
          </span>
        );
      } else {
        parts.push(
          <code
            key={`c-${keyBase}`}
            className={
              variant === "overleaf"
                ? "ol-inline-code"
                : "px-1 py-0.5 rounded bg-black/10 font-mono text-[0.9em]"
            }
          >
            {inner}
          </code>
        );
      }
    } else if (token.startsWith("*") && token.endsWith("*") && token.length > 2) {
      parts.push(
        <em key={`i-${keyBase}`} className="italic opacity-90">
          {token.slice(1, -1)}
        </em>
      );
    } else {
      parts.push(token);
    }
    lastIndex = regex.lastIndex;
  }

  if (lastIndex < line.length) {
    parts.push(line.slice(lastIndex));
  }
  return parts.length > 0 ? parts : "\u00A0";
}

function renderTextChunk(chunk: string, chunkKey: string, variant: "default" | "overleaf"): React.ReactNode {
  const lines = chunk.split("\n");
  return lines.map((line, lIdx) => {
    const trimmed = line.trim();
    const rowKey = `${chunkKey}-${lIdx}`;

    if (trimmed.startsWith("### ")) {
      return (
        <div
          key={`h3-${rowKey}`}
          className="font-semibold mt-1.5 mb-1 text-current"
          style={variant === "overleaf" ? { fontSize: "12px", color: "inherit" } : undefined}
        >
          {renderInline(trimmed.slice(4), rowKey, variant)}
        </div>
      );
    }
    if (trimmed.startsWith("## ")) {
      return (
        <div
          key={`h2-${rowKey}`}
          className="font-bold mt-2 mb-1 text-current"
          style={variant === "overleaf" ? { fontSize: "13px", color: "inherit" } : undefined}
        >
          {renderInline(trimmed.slice(3), rowKey, variant)}
        </div>
      );
    }
    if (trimmed.startsWith("- ") || trimmed.startsWith("* ")) {
      return (
        <div key={`li-${rowKey}`} className="flex items-start gap-1.5 ml-1 my-0.5">
          <span className="shrink-0 opacity-80" style={variant === "overleaf" ? { color: "var(--ol-accent, #e04f33)" } : undefined}>
            •
          </span>
          <div className="min-w-0 flex-1">{renderInline(trimmed.slice(2), rowKey, variant)}</div>
        </div>
      );
    }
    const ordMatch = trimmed.match(/^(\d+\.)\s+(.*)$/);
    if (ordMatch) {
      return (
        <div key={`ol-${rowKey}`} className="flex items-start gap-1.5 ml-1 my-0.5">
          <span className="shrink-0 font-semibold opacity-80">{ordMatch[1]}</span>
          <div className="min-w-0 flex-1">{renderInline(ordMatch[2], rowKey, variant)}</div>
        </div>
      );
    }
    return (
      <div key={`p-${rowKey}`} className={trimmed ? "my-0.5" : "h-2"}>
        {trimmed ? renderInline(line, rowKey, variant) : null}
      </div>
    );
  });
}

export const EMOJI_STRIP_RE = /[\u{1F000}-\u{1FAFF}\u2600-\u27BF\u2300-\u23FF\u2B00-\u2BFF\uFE0F\u200D]/gu;

export const FormattedMarkdown: React.FC<FormattedMarkdownProps> = ({
  text,
  variant = "default",
  className = "",
}) => {
  const safeText = String(text || "").replace(EMOJI_STRIP_RE, "").replace(/ {2,}/g, " ");
  const segments: React.ReactNode[] = [];
  const codeBlockRegex = /```([a-zA-Z0-9_-]*)\n?([\s\S]*?)```/g;
  let lastIdx = 0;
  let match: RegExpExecArray | null;
  let blockIdx = 0;

  while ((match = codeBlockRegex.exec(safeText)) !== null) {
    if (match.index > lastIdx) {
      segments.push(
        <React.Fragment key={`txt-${blockIdx}`}>
          {renderTextChunk(safeText.slice(lastIdx, match.index), `t${blockIdx}`, variant)}
        </React.Fragment>
      );
    }
    segments.push(
      <pre
        key={`code-${blockIdx}`}
        className="my-1.5 p-2.5 rounded-lg bg-black/15 font-mono text-[11px] overflow-x-auto whitespace-pre"
      >
        <code>{match[2].trimEnd()}</code>
      </pre>
    );
    lastIdx = codeBlockRegex.lastIndex;
    blockIdx++;
  }

  if (lastIdx < safeText.length) {
    segments.push(
      <React.Fragment key={`txt-end-${blockIdx}`}>
        {renderTextChunk(safeText.slice(lastIdx), `te${blockIdx}`, variant)}
      </React.Fragment>
    );
  }

  return <div className={`break-words leading-relaxed ${className}`.trim()}>{segments}</div>;
};

