"use client";

import React, { useState } from "react";
import Image from "next/image";

interface PandaMascotProps {
  size?: number | string;
  className?: string;
  interactive?: boolean;
  priority?: boolean;
  alt?: string;
  onClick?: () => void;
  speechBubble?: string;
  showSpeechOnHover?: boolean;
  withHole?: boolean;
}

export const PandaMascot: React.FC<PandaMascotProps> = ({
  size = 48,
  className = "",
  interactive = true,
  priority = false,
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
      className={`relative inline-flex items-center justify-center select-none pointer-events-auto ${className}`}
      style={{
        width: `${numSize}px`,
        height: `${numSize}px`,
      }}
    >
      <div
        className="relative w-full h-full flex items-center justify-center transition-transform duration-150 ease-out pointer-events-none"
        style={{
          transform: isHovered ? "scale(1.04) translateY(-1px)" : "scale(1)",
          filter: isHovered
            ? "drop-shadow(0 4px 12px rgba(15, 23, 42, 0.08))"
            : "drop-shadow(0 2px 4px rgba(0, 0, 0, 0.04))",
        }}
      >
        <Image
          src="/mascot-panda.png"
          alt={alt}
          width={numSize}
          height={numSize}
          className="w-full h-full object-contain pointer-events-none"
          priority={priority}
        />
      </div>
    </div>
  );
};
