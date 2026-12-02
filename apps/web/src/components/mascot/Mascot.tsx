"use client";

import React from "react";
import type { MascotState } from "./mascotEvents";

export type { MascotState };
export type MascotSize = "sm" | "md" | "lg" | "auto" | number;
export type MascotVariant = "logo" | "full";

export interface MascotProps {
  state?: MascotState;
  size?: MascotSize;
  variant?: MascotVariant;
  decorative?: boolean;
  alt?: string;
  className?: string;
  interactive?: boolean;
  onClick?: () => void;
}

const SIZE_MAP: Record<"sm" | "md" | "lg", number> = {
  sm: 32,
  md: 64,
  lg: 112,
};

const STATE_LABELS: Record<MascotState, string> = {
  idle: "ResearchSathi Companion Panda",
  waving: "ResearchSathi Panda waving hello",
  thinking: "ResearchSathi Panda thinking with a magnifying glass",
  reading: "ResearchSathi Panda reading an open research book",
  celebrating: "ResearchSathi Panda celebrating success",
  loading: "ResearchSathi Panda searching references",
  error: "ResearchSathi Panda shrugging on an error or empty state",
};

function resolveBoxStyle(size: MascotSize): React.CSSProperties | undefined {
  if (size === "auto") return undefined;
  const px = typeof size === "number" ? size : SIZE_MAP[size] ?? 64;
  return { width: `${px}px`, height: `${px}px` };
}

export const Mascot: React.FC<MascotProps> = ({
  state = "idle",
  size = "md",
  variant = "full",
  decorative = false,
  alt,
  className = "",
  interactive = false,
  onClick,
}) => {
  const boxStyle = resolveBoxStyle(size);
  const label = alt ?? STATE_LABELS[state] ?? STATE_LABELS.idle;
  const isDecorative = decorative || alt === "";

  const wrapperProps = isDecorative
    ? { "aria-hidden": true as const }
    : { role: "img" as const, "aria-label": label };

  if (variant === "logo") {
    return (
      <span
        {...wrapperProps}
        onClick={onClick}
        data-testid="mascot-logo"
        data-mascot-state={state}
        className={`rs-mascot rs-mascot-logo ${interactive ? "is-interactive" : ""} ${className}`.trim()}
        style={boxStyle}
      >
        <svg
          viewBox="0 0 64 64"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
          className="rs-mascot-svg"
          aria-hidden="true"
        >
          <circle cx="15" cy="21" r="8.5" fill="var(--mascot-ink, #141413)" />
          <circle cx="49" cy="21" r="8.5" fill="var(--mascot-ink, #141413)" />
          <ellipse
            cx="32"
            cy="38"
            rx="21.5"
            ry="18.5"
            fill="var(--mascot-fur, #FFFFFF)"
            stroke="var(--mascot-ink, #141413)"
            strokeWidth="3.2"
          />
          <g transform="rotate(-6 32 14)">
            <polygon
              points="32,5 52,13 32,20 12,13"
              fill="var(--mascot-ink, #141413)"
              stroke="var(--mascot-ink, #141413)"
              strokeWidth="2"
              strokeLinejoin="round"
            />
            <path d="M21 16 L21 20.5 Q32 24 43 20.5 L43 16" fill="var(--mascot-ink, #141413)" />
            <path d="M47 14 Q51 18 50 24" stroke="var(--mascot-accent, #C4452D)" strokeWidth="2.6" strokeLinecap="round" />
            <circle cx="50" cy="25" r="2.6" fill="var(--mascot-accent, #C4452D)" stroke="var(--mascot-ink, #141413)" strokeWidth="1.2" />
          </g>
          <ellipse cx="22.5" cy="37" rx="7" ry="8" transform="rotate(-12 22.5 37)" fill="var(--mascot-ink, #141413)" />
          <ellipse cx="41.5" cy="37" rx="7" ry="8" transform="rotate(12 41.5 37)" fill="var(--mascot-ink, #141413)" />
          <g className="rs-m-eyes">
            <circle cx="24" cy="35.5" r="2.6" fill="#FFFFFF" />
            <circle cx="40" cy="35.5" r="2.6" fill="#FFFFFF" />
            <circle cx="24.6" cy="35.8" r="1.2" fill="var(--mascot-ink, #141413)" />
            <circle cx="39.4" cy="35.8" r="1.2" fill="var(--mascot-ink, #141413)" />
          </g>
          <ellipse cx="32" cy="44" rx="3.5" ry="2.3" fill="var(--mascot-ink, #141413)" />
          <path d="M28 48.5 Q32 51.8 36 48.5" stroke="var(--mascot-ink, #141413)" strokeWidth="2.4" strokeLinecap="round" />
        </svg>
      </span>
    );
  }

  const headTransform =
    state === "thinking" ? "rotate(5 100 78)" : state === "error" ? "rotate(-4 100 78)" : undefined;
  const capTransform =
    state === "error" ? "rotate(-14 100 36)" : "rotate(-6 100 36)";

  return (
    <span
      {...wrapperProps}
      onClick={onClick}
      data-testid="mascot"
      data-mascot-state={state}
      className={`rs-mascot rs-mascot-full is-state-${state} ${interactive ? "is-interactive" : ""} ${className}`.trim()}
      style={boxStyle}
    >
      <svg
        viewBox="0 0 200 200"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className="rs-mascot-svg"
        aria-hidden="true"
      >
        <ellipse cx="102" cy="184" rx="46" ry="7" fill="var(--mascot-ink, #141413)" opacity="0.22" />

        <g className="rs-m-body">
          {/* Legs */}
          <rect x="68" y="156" width="24" height="24" rx="10" fill="var(--mascot-ink, #141413)" stroke="var(--mascot-ink, #141413)" strokeWidth="3.5" />
          <rect x="108" y="156" width="24" height="24" rx="10" fill="var(--mascot-ink, #141413)" stroke="var(--mascot-ink, #141413)" strokeWidth="3.5" />

          {/* Chubby Torso */}
          <ellipse cx="100" cy="138" rx="44" ry="35" fill="var(--mascot-fur, #FFFFFF)" stroke="var(--mascot-ink, #141413)" strokeWidth="3.8" />
          <path d="M60 122 C72 110, 128 110, 140 122 C136 134, 120 138, 100 138 C80 138, 64 134, 60 122 Z" fill="var(--mascot-ink, #141413)" />

          {/* Idle & Waving left arm holding field notebook with terracotta bookmark */}
          {(state === "idle" || state === "waving") && (
            <g>
              <rect x="37" y="124" width="32" height="36" rx="4" transform="rotate(-8 53 142)" fill="var(--mascot-surface, #EEE4D1)" stroke="var(--mascot-ink, #141413)" strokeWidth="3.4" />
              <line x1="46" y1="135" x2="61" y2="133" stroke="var(--mascot-ink, #141413)" strokeWidth="2.5" strokeLinecap="round" />
              <line x1="47" y1="143" x2="62" y2="141" stroke="var(--mascot-ink, #141413)" strokeWidth="2.5" strokeLinecap="round" />
              <path d="M57 124 L64 123 L65 136 L61 133 L57 136 Z" fill="var(--mascot-accent, #C4452D)" stroke="var(--mascot-ink, #141413)" strokeWidth="2" />
              <ellipse cx="64" cy="142" rx="10" ry="12" transform="rotate(20 64 142)" fill="var(--mascot-ink, #141413)" />
            </g>
          )}

          {/* Idle resting right arm */}
          {state === "idle" && (
            <ellipse cx="141" cy="138" rx="12" ry="18" transform="rotate(-14 141 138)" fill="var(--mascot-ink, #141413)" />
          )}

          {/* Waving right arm: open-palm wave */}
          {state === "waving" && (
            <g className="rs-m-wave-arm">
              <path d="M138 120 C154 112, 166 94, 162 80" stroke="var(--mascot-ink, #141413)" strokeWidth="20" strokeLinecap="round" />
              <circle cx="163" cy="76" r="11.5" fill="var(--mascot-ink, #141413)" />
              <ellipse cx="151.5" cy="78" rx="4.5" ry="6.8" transform="rotate(-36 151.5 78)" fill="var(--mascot-ink, #141413)" />
              <ellipse cx="163" cy="77" rx="5.5" ry="4.5" fill="#FFFFFF" />
              <path d="M178 63 Q184 69 181 78" stroke="var(--mascot-ink, #141413)" strokeWidth="3" strokeLinecap="round" />
              <path d="M185 58 Q192 66 189 77" stroke="var(--mascot-accent, #C4452D)" strokeWidth="3" strokeLinecap="round" />
            </g>
          )}

          {/* Thinking right arm holding magnifying glass */}
          {state === "thinking" && (
            <g className="rs-m-glass">
              <path d="M138 124 C154 120, 162 108, 158 98" stroke="var(--mascot-ink, #141413)" strokeWidth="19" strokeLinecap="round" />
              <line x1="158" y1="98" x2="169" y2="83" stroke="var(--mascot-ink, #141413)" strokeWidth="5" strokeLinecap="round" />
              <circle cx="176" cy="70" r="15" fill="var(--mascot-surface, #EEE4D1)" fillOpacity="0.82" stroke="var(--mascot-ink, #141413)" strokeWidth="3.6" />
              <circle cx="176" cy="70" r="10.5" stroke="var(--mascot-accent, #C4452D)" strokeWidth="2.5" />
              <circle cx="157" cy="96" r="10.5" fill="var(--mascot-ink, #141413)" />
            </g>
          )}

          {/* Loading / searching: resting left arm + active scanning magnifying glass */}
          {state === "loading" && (
            <g>
              <ellipse cx="60" cy="138" rx="11" ry="17" transform="rotate(14 60 138)" fill="var(--mascot-ink, #141413)" />
              <g className="rs-m-glass">
                <path d="M138 124 C154 118, 166 106, 166 94" stroke="var(--mascot-ink, #141413)" strokeWidth="19" strokeLinecap="round" />
                <line x1="164" y1="90" x2="150" y2="76" stroke="var(--mascot-ink, #141413)" strokeWidth="5.5" strokeLinecap="round" />
                <circle cx="136" cy="64" r="18" fill="var(--mascot-surface, #EEE4D1)" fillOpacity="0.72" stroke="var(--mascot-ink, #141413)" strokeWidth="3.8" />
                <circle cx="136" cy="64" r="12.5" stroke="var(--mascot-accent, #C4452D)" strokeWidth="2.5" />
                <circle cx="165" cy="92" r="10.5" fill="var(--mascot-ink, #141413)" />
              </g>
              <circle className="rs-m-pulse-dot" cx="170" cy="40" r="4" fill="var(--mascot-accent, #C4452D)" />
              <circle className="rs-m-pulse-dot-2" cx="182" cy="40" r="3.5" fill="var(--mascot-ink, #141413)" />
            </g>
          )}

          {/* Celebrating arms up */}
          {state === "celebrating" && (
            <g className="rs-m-celebrate-arms">
              <path d="M62 122 C44 106, 38 86, 44 68" stroke="var(--mascot-ink, #141413)" strokeWidth="20" strokeLinecap="round" />
              <circle cx="44" cy="64" r="11" fill="var(--mascot-ink, #141413)" />
              <path d="M138 122 C156 106, 162 86, 156 68" stroke="var(--mascot-ink, #141413)" strokeWidth="20" strokeLinecap="round" />
              <circle cx="156" cy="64" r="11" fill="var(--mascot-ink, #141413)" />
            </g>
          )}

          {/* Error / oops sheepish shrug arms */}
          {state === "error" && (
            <g>
              <path d="M62 126 C46 126, 36 116, 34 104" stroke="var(--mascot-ink, #141413)" strokeWidth="19" strokeLinecap="round" />
              <circle cx="33" cy="100" r="10.5" fill="var(--mascot-ink, #141413)" />
              <ellipse cx="33" cy="101" rx="4.5" ry="3.8" fill="#FFFFFF" />
              <path d="M138 126 C154 126, 164 116, 166 104" stroke="var(--mascot-ink, #141413)" strokeWidth="19" strokeLinecap="round" />
              <circle cx="167" cy="100" r="10.5" fill="var(--mascot-ink, #141413)" />
              <ellipse cx="167" cy="101" rx="4.5" ry="3.8" fill="#FFFFFF" />
            </g>
          )}

          {/* Terracotta Scarf */}
          <path d="M68 106 Q100 120 132 106 L128 119 Q100 131 72 119 Z" fill="var(--mascot-accent, #C4452D)" stroke="var(--mascot-ink, #141413)" strokeWidth="3.2" strokeLinejoin="round" />
          {(state === "idle" || state === "waving" || state === "celebrating") && (
            <path d="M110 116 L123 115 L125 136 L112 132 Z" fill="var(--mascot-accent, #C4452D)" stroke="var(--mascot-ink, #141413)" strokeWidth="3" strokeLinejoin="round" />
          )}

          {/* Head Assembly */}
          <g transform={headTransform}>
            <circle cx="62" cy="48" r="17.5" fill="var(--mascot-ink, #141413)" />
            <circle cx="138" cy="48" r="17.5" fill="var(--mascot-ink, #141413)" />
            <ellipse cx="100" cy="78" rx="47" ry="38" fill="var(--mascot-fur, #FFFFFF)" stroke="var(--mascot-ink, #141413)" strokeWidth="3.8" />

            {/* Tilted Mortarboard + Terracotta Tassel */}
            <g transform={capTransform}>
              <polygon points="100,14 142,30 100,44 58,30" fill="var(--mascot-ink, #141413)" stroke="var(--mascot-ink, #141413)" strokeWidth="3" strokeLinejoin="round" />
              <path d="M76 37 L76 46 Q100 54 124 46 L124 37" fill="var(--mascot-ink, #141413)" stroke="var(--mascot-ink, #141413)" strokeWidth="3" />
              <path d="M132 33 Q142 42 140 58" stroke="var(--mascot-accent, #C4452D)" strokeWidth="3.5" strokeLinecap="round" />
              <circle cx="140" cy="60" r="4.5" fill="var(--mascot-accent, #C4452D)" stroke="var(--mascot-ink, #141413)" strokeWidth="2" />
            </g>

            {/* Eye Patches */}
            <ellipse cx="80" cy="77" rx="15" ry="16.5" transform="rotate(-12 80 77)" fill="var(--mascot-ink, #141413)" />
            <ellipse cx="120" cy="77" rx="15" ry="16.5" transform="rotate(12 120 77)" fill="var(--mascot-ink, #141413)" />

            {/* Eyes by state */}
            {state === "celebrating" ? (
              <g>
                <path d="M74 78 Q80 71 86 78" stroke="#FFFFFF" strokeWidth="3.4" strokeLinecap="round" />
                <path d="M114 78 Q120 71 126 78" stroke="#FFFFFF" strokeWidth="3.4" strokeLinecap="round" />
              </g>
            ) : (
              <g className="rs-m-eyes">
                <circle
                  cx={state === "loading" ? 84 : 82.5}
                  cy={state === "thinking" ? 72 : state === "reading" ? 80 : 75}
                  r="5.3"
                  fill="#FFFFFF"
                />
                <circle
                  cx={state === "loading" ? 120 : 117.5}
                  cy={state === "thinking" ? 72 : state === "reading" ? 80 : 75}
                  r="5.3"
                  fill="#FFFFFF"
                />
                <circle
                  cx={state === "loading" ? 85.5 : state === "error" ? 81 : 84}
                  cy={state === "thinking" ? 71 : state === "reading" ? 81.5 : 75.5}
                  r="2.4"
                  fill="var(--mascot-ink, #141413)"
                />
                <circle
                  cx={state === "loading" ? 121.5 : state === "error" ? 119 : 116}
                  cy={state === "thinking" ? 71 : state === "reading" ? 81.5 : 75.5}
                  r="2.4"
                  fill="var(--mascot-ink, #141413)"
                />
                <circle
                  cx={state === "loading" ? 86 : 85}
                  cy={state === "thinking" ? 69.5 : state === "reading" ? 79.5 : 73.2}
                  r="1.4"
                  fill="#FFFFFF"
                />
                <circle
                  cx={state === "loading" ? 122 : 117}
                  cy={state === "thinking" ? 69.5 : state === "reading" ? 79.5 : 73.2}
                  r="1.4"
                  fill="#FFFFFF"
                />
              </g>
            )}

            {/* Nose & Mouth */}
            <ellipse cx="100" cy="90" rx="7" ry="4.7" fill="var(--mascot-ink, #141413)" />
            {state === "celebrating" ? (
              <path d="M89 97 Q100 109 111 97" stroke="var(--mascot-ink, #141413)" strokeWidth="3.4" strokeLinecap="round" fill="var(--mascot-accent, #C4452D)" />
            ) : state === "error" ? (
              <path d="M91 101 Q96 97 100 100 Q104 103 109 98" stroke="var(--mascot-ink, #141413)" strokeWidth="3.2" strokeLinecap="round" />
            ) : state === "loading" ? (
              <circle cx="100" cy="99" r="3" fill="var(--mascot-ink, #141413)" />
            ) : state === "thinking" ? (
              <path d="M94 98 Q101 100 108 97" stroke="var(--mascot-ink, #141413)" strokeWidth="3.2" strokeLinecap="round" />
            ) : (
              <path d="M91 99 Q100 106 109 99" stroke="var(--mascot-ink, #141413)" strokeWidth="3.4" strokeLinecap="round" />
            )}
          </g>

          {/* Thinking paw on chin (above head) */}
          {state === "thinking" && (
            <g>
              <path d="M62 128 C54 114, 70 104, 82 103" stroke="var(--mascot-ink, #141413)" strokeWidth="19" strokeLinecap="round" />
              <ellipse cx="85" cy="103" rx="10" ry="8" fill="var(--mascot-ink, #141413)" />
            </g>
          )}

          {/* Reading open book in front */}
          {state === "reading" && (
            <g>
              <path d="M62 126 L100 132 L100 166 L62 160 Z" fill="var(--mascot-surface, #EEE4D1)" stroke="var(--mascot-ink, #141413)" strokeWidth="3.4" strokeLinejoin="round" />
              <path d="M138 126 L100 132 L100 166 L138 160 Z" fill="var(--mascot-fur, #FFFFFF)" stroke="var(--mascot-ink, #141413)" strokeWidth="3.4" strokeLinejoin="round" />
              <path d="M114 130 L121 129 L121 146 L117.5 142 L114 146 Z" fill="var(--mascot-accent, #C4452D)" stroke="var(--mascot-ink, #141413)" strokeWidth="1.8" />
              <line x1="70" y1="138" x2="92" y2="141" stroke="var(--mascot-ink, #141413)" strokeWidth="2.4" strokeLinecap="round" />
              <line x1="70" y1="147" x2="92" y2="150" stroke="var(--mascot-ink, #141413)" strokeWidth="2.4" strokeLinecap="round" />
              <line x1="108" y1="150" x2="128" y2="147" stroke="var(--mascot-ink, #141413)" strokeWidth="2.4" strokeLinecap="round" />
              <ellipse cx="58" cy="144" rx="10" ry="11" fill="var(--mascot-ink, #141413)" />
              <ellipse cx="142" cy="144" rx="10" ry="11" fill="var(--mascot-ink, #141413)" />
            </g>
          )}

          {/* Celebrating geometric confetti */}
          {state === "celebrating" && (
            <g className="rs-m-confetti">
              <rect x="26" y="34" width="9" height="9" transform="rotate(18 30 38)" fill="var(--mascot-accent, #C4452D)" stroke="var(--mascot-ink, #141413)" strokeWidth="2" />
              <circle cx="174" cy="40" r="5" fill="var(--mascot-accent, #C4452D)" stroke="var(--mascot-ink, #141413)" strokeWidth="2" />
              <polygon points="168,20 176,14 179,24" fill="var(--mascot-ink, #141413)" />
              <rect x="34" y="18" width="8" height="4" transform="rotate(-24 38 20)" fill="var(--mascot-ink, #141413)" />
            </g>
          )}
        </g>
      </svg>
    </span>
  );
};
