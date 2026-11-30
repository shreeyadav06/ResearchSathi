"use client";

import React, { useState } from "react";

interface PandaMascotProps {
  size?: number | string;
  className?: string;
  interactive?: boolean;
  priority?: boolean;
  withHole?: boolean;
  alt?: string;
  onClick?: () => void;
}

export const PandaMascot: React.FC<PandaMascotProps> = ({
  size = 48,
  className = "",
  interactive = true,
  alt = "ResearchSathi Mascot Panda",
  onClick,
}) => {
  const [isHovered, setIsHovered] = useState<boolean>(false);
  const numSize = typeof size === "number" ? size : parseInt(size as string, 10) || 48;

  return (
    <div
      onClick={onClick}
      onMouseEnter={interactive ? () => setIsHovered(true) : undefined}
      onMouseLeave={interactive ? () => setIsHovered(false) : undefined}
      role="img"
      aria-label={alt}
      data-testid="panda-mascot"
      data-hovered={isHovered ? "true" : "false"}
      className={`rs-panda-mascot ${interactive ? "is-interactive" : ""} ${isHovered ? "is-hovered" : ""} ${className}`.trim()}
      style={{
        width: `${numSize}px`,
        height: `${numSize}px`,
      }}
    >
      <svg
        viewBox="0 0 120 120"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className="rs-panda-svg"
        aria-hidden="true"
      >
        <circle className="rs-panda-aura" cx="60" cy="62" r="46" />

        <g className="rs-panda-body">
          {/* Ears */}
          <g className="rs-panda-ears">
            <circle cx="30" cy="30" r="13" className="rs-panda-dark" />
            <circle cx="90" cy="30" r="13" className="rs-panda-dark" />
            <circle cx="30" cy="30" r="5" className="rs-panda-accent-fill" />
            <circle cx="90" cy="30" r="5" className="rs-panda-accent-fill" />
          </g>

          {/* Torso */}
          <ellipse cx="60" cy="94" rx="28" ry="20" className="rs-panda-light rs-panda-outline" />
          <path d="M35 86 C42 78, 78 78, 85 86 C83 94, 73 98, 60 98 C47 98, 37 94, 35 86 Z" className="rs-panda-dark" />

          {/* Scarf / Scholarly Collar */}
          <path d="M40 76 Q60 85 80 76 L77 83 Q60 91 43 83 Z" className="rs-panda-highlight-fill" />

          {/* Head */}
          <ellipse cx="60" cy="54" rx="34" ry="29" className="rs-panda-light rs-panda-outline" />

          {/* Eye patches */}
          <ellipse
            cx="45"
            cy="52"
            rx="10.5"
            ry="12.5"
            transform="rotate(-16 45 52)"
            className="rs-panda-dark"
          />
          <ellipse
            cx="75"
            cy="52"
            rx="10.5"
            ry="12.5"
            transform="rotate(16 75 52)"
            className="rs-panda-dark"
          />

          {/* Eyes */}
          <circle cx="46" cy="51" r="4" className="rs-panda-eye-white" />
          <circle cx="74" cy="51" r="4" className="rs-panda-eye-white" />
          <circle cx="47" cy="51" r="2.1" className="rs-panda-pupil" />
          <circle cx="75" cy="51" r="2.1" className="rs-panda-pupil" />
          <circle cx="48" cy="49.5" r="1" fill="#ffffff" />
          <circle cx="76" cy="49.5" r="1" fill="#ffffff" />

          {/* Nose & Snout */}
          <ellipse cx="60" cy="61" rx="5.2" ry="3.6" className="rs-panda-dark" />
          <path
            d="M54 67 Q60 72 66 67"
            className="rs-panda-smile"
            strokeWidth="2.4"
            strokeLinecap="round"
          />

          {/* Left resting paw */}
          <ellipse
            cx="33"
            cy="92"
            rx="9"
            ry="11"
            transform="rotate(20 33 92)"
            className="rs-panda-dark"
          />
        </g>

        {/* Animated waving right paw */}
        <g className="rs-panda-paw">
          <rect
            x="84"
            y="62"
            width="16"
            height="24"
            rx="8"
            transform="rotate(-18 92 74)"
            className="rs-panda-dark"
          />
          <circle cx="94" cy="64" r="3.5" className="rs-panda-highlight-fill" />
        </g>
      </svg>
    </div>
  );
};
