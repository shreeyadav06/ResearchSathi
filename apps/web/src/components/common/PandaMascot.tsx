"use client";

import React from "react";
import { Mascot, type MascotState, type MascotVariant } from "@/components/mascot/Mascot";

interface PandaMascotProps {
  size?: number | string;
  className?: string;
  interactive?: boolean;
  priority?: boolean;
  withHole?: boolean;
  variant?: MascotVariant;
  state?: MascotState;
  decorative?: boolean;
  alt?: string;
  onClick?: () => void;
}

export const PandaMascot: React.FC<PandaMascotProps> = ({
  size = 48,
  className = "",
  interactive = true,
  variant,
  state = "idle",
  decorative = false,
  alt = "ResearchSathi Mascot Panda",
  onClick,
}) => {
  const numSize = typeof size === "number" ? size : parseInt(size as string, 10) || 48;
  const resolvedVariant: MascotVariant = variant ?? (numSize <= 44 ? "logo" : "full");

  return (
    <Mascot
      variant={resolvedVariant}
      state={state}
      size={numSize}
      interactive={interactive}
      decorative={decorative}
      alt={alt}
      className={className}
      onClick={onClick}
    />
  );
};
