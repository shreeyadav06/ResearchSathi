"use client";

import React, { useState, useEffect, useRef } from "react";
import Image from "next/image";

interface PandaMascotProps {
  size?: number | string;
  className?: string;
  interactive?: boolean; // When true, smoothly tilts and tracks cursor
  onClick?: () => void;
  speechBubble?: string;
  showSpeechOnHover?: boolean;
  withHole?: boolean;
}

export const PandaMascot: React.FC<PandaMascotProps> = ({
  size = 48,
  className = "",
  interactive = true,
  onClick,
  speechBubble,
  showSpeechOnHover = false,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const [tilt, setTilt] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [isHovered, setIsHovered] = useState<boolean>(false);

  // Smooth cursor tracking with 3D perspective tilt
  useEffect(() => {
    if (!interactive) return;

    let rafId: number;

    const handleMouseMove = (e: MouseEvent) => {
      if (!containerRef.current) return;
      const rect = containerRef.current.getBoundingClientRect();
      const centerX = rect.left + rect.width / 2;
      const centerY = rect.top + rect.height / 2;

      const deltaX = e.clientX - centerX;
      const deltaY = e.clientY - centerY;
      const distance = Math.hypot(deltaX, deltaY);

      if (distance === 0) {
        setTilt({ x: 0, y: 0 });
        return;
      }

      // Max tilt degrees: 14 deg
      const maxTilt = 14;
      const tiltFactor = Math.min(maxTilt, distance / 40);
      const angle = Math.atan2(deltaY, deltaX);

      // Invert Y for natural look-towards 3D tilt
      const targetTiltY = Math.cos(angle) * tiltFactor;
      const targetTiltX = -Math.sin(angle) * tiltFactor * 0.7;

      rafId = requestAnimationFrame(() => {
        setTilt({ x: targetTiltX, y: targetTiltY });
      });
    };

    window.addEventListener("mousemove", handleMouseMove, { passive: true });

    return () => {
      window.removeEventListener("mousemove", handleMouseMove);
      if (rafId) cancelAnimationFrame(rafId);
    };
  }, [interactive]);

  const numSize = typeof size === "number" ? size : parseInt(size as string, 10) || 48;

  return (
    <div
      ref={containerRef}
      onClick={onClick}
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => {
        setIsHovered(false);
        setTilt({ x: 0, y: 0 });
      }}
      className={`relative inline-flex items-center justify-center select-none ${className}`}
      style={{
        width: `${numSize}px`,
        height: `${numSize}px`,
        cursor: onClick ? "pointer" : "default",
      }}
      title="ResearchSathi Scholar Panda"
    >
      {/* Speech Bubble Tooltip */}
      {(speechBubble || (showSpeechOnHover && isHovered)) && (
        <div
          className="absolute -top-9 left-1/2 -translate-x-1/2 whitespace-nowrap px-2.5 py-1 rounded-full bg-stone-900 text-white text-[10px] font-semibold tracking-tight shadow-lg z-50 pointer-events-none animate-in fade-in zoom-in-95 duration-150"
          style={{ letterSpacing: "0.2px" }}
        >
          {speechBubble || "Research Assistant Online"}
          <div className="absolute top-full left-1/2 -translate-x-1/2 w-0 h-0 border-x-4 border-x-transparent border-t-4 border-t-stone-900" />
        </div>
      )}

      {/* 3D Tilted Mascot Container */}
      <div
        className="w-full h-full flex items-center justify-center transition-transform duration-100 ease-out"
        style={{
          transform: `perspective(400px) rotateX(${tilt.x}deg) rotateY(${tilt.y}deg) scale(${
            isHovered ? 1.08 : 1
          })`,
          filter: isHovered
            ? "drop-shadow(0 6px 12px rgba(232, 67, 42, 0.22))"
            : "drop-shadow(0 2px 4px rgba(0, 0, 0, 0.08))",
        }}
      >
        <img
          src="/mascot-panda.png"
          alt="ResearchSathi Mascot Panda"
          width={numSize}
          height={numSize}
          className="w-full h-full object-contain pointer-events-none"
          loading="eager"
        />
      </div>
    </div>
  );
};
