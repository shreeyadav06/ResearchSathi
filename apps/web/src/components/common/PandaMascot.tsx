"use client";

import React, { useState, useEffect, useRef } from "react";

interface PandaMascotProps {
  size?: number | string;
  className?: string;
  withHole?: boolean;
  interactive?: boolean; // When true, tracks cursor
  onClick?: () => void;
}

export const PandaMascot: React.FC<PandaMascotProps> = ({
  size = 48,
  className = "",
  withHole = true,
  interactive = true,
  onClick,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const [pupilOffset, setPupilOffset] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [headTilt, setHeadTilt] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [isBlinking, setIsBlinking] = useState<boolean>(false);
  const [isHovered, setIsHovered] = useState<boolean>(false);

  // Random blink interval for living character feel
  useEffect(() => {
    const blinkInterval = setInterval(() => {
      setIsBlinking(true);
      setTimeout(() => setIsBlinking(false), 160);
    }, 3800 + Math.random() * 2500);

    return () => clearInterval(blinkInterval);
  }, []);

  // Cursor tracking calculation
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
        setPupilOffset({ x: 0, y: 0 });
        setHeadTilt({ x: 0, y: 0 });
        return;
      }

      // Max eye travel distance: 4.5px
      const maxEyeDist = 4.5;
      const eyeTravel = Math.min(maxEyeDist, distance / 35);
      const angle = Math.atan2(deltaY, deltaX);

      const targetPupilX = Math.cos(angle) * eyeTravel;
      const targetPupilY = Math.sin(angle) * eyeTravel;

      // Subtle 3D parallax head tilt: 2.2px
      const maxHeadTilt = 2.2;
      const headTravel = Math.min(maxHeadTilt, distance / 70);
      const targetHeadX = Math.cos(angle) * headTravel;
      const targetHeadY = Math.sin(angle) * headTravel;

      rafId = requestAnimationFrame(() => {
        setPupilOffset({ x: targetPupilX, y: targetPupilY });
        setHeadTilt({ x: targetHeadX, y: targetHeadY });
      });
    };

    window.addEventListener("mousemove", handleMouseMove, { passive: true });

    return () => {
      window.removeEventListener("mousemove", handleMouseMove);
      if (rafId) cancelAnimationFrame(rafId);
    };
  }, [interactive]);

  return (
    <div
      ref={containerRef}
      onClick={onClick}
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
      style={{
        display: "inline-flex",
        alignItems: "center",
        justifyContent: "center",
        cursor: onClick ? "pointer" : "default",
        userSelect: "none",
        transition: "transform 0.15s ease",
        transform: isHovered ? "scale(1.05)" : "scale(1)",
      }}
      className={className}
      title="ResearchSathi Scholar Panda"
    >
      <svg
        width={size}
        height={typeof size === "number" ? Math.round(size * 0.88) : size}
        viewBox="0 0 160 140"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
      >
        {/* 1. Ground Hole (Stays rooted to surface) */}
        {withHole && (
          <ellipse cx="80" cy="118" rx="68" ry="16" fill="#0f172a" />
        )}

        {/* 2. Ears (Parallax in subtle opposite direction) */}
        <g style={{ transform: `translate(${-headTilt.x * 0.4}px, ${-headTilt.y * 0.4}px)` }}>
          <circle cx="45" cy="40" r="18" fill="#0f172a" stroke="#0f172a" strokeWidth="3" />
          <circle cx="115" cy="40" r="18" fill="#0f172a" stroke="#0f172a" strokeWidth="3" />
          {/* Inner ear soft shading */}
          <circle cx="46" cy="40" r="9" fill="#334155" opacity="0.35" />
          <circle cx="114" cy="40" r="9" fill="#334155" opacity="0.35" />
        </g>

        {/* 3. Main Head Group (Subtle 3D tilt tracking cursor) */}
        <g style={{ transform: `translate(${headTilt.x}px, ${headTilt.y}px)`, transition: "transform 0.05s ease-out" }}>
          {/* Head Shape */}
          <path
            d="M36 74 C34 50, 52 30, 80 30 C108 30, 126 50, 124 74 C122 94, 110 108, 80 108 C50 108, 38 94, 36 74 Z"
            fill="#FFFFFF"
            stroke="#0f172a"
            strokeWidth="4.5"
            strokeLinejoin="round"
          />

          {/* Eye Patches (Fixed to Head) */}
          <ellipse
            cx="58"
            cy="66"
            rx="13.5"
            ry="18"
            transform="rotate(-15 58 66)"
            fill="#0f172a"
          />
          <ellipse
            cx="102"
            cy="66"
            rx="13.5"
            ry="18"
            transform="rotate(15 102 66)"
            fill="#0f172a"
          />

          {/* Rosy Soft Cheeks */}
          <circle cx="42" cy="79" r="6" fill="#f43f5e" opacity="0.22" />
          <circle cx="118" cy="79" r="6" fill="#f43f5e" opacity="0.22" />

          {/* Interactive Eyes / Pupils (Tracking Cursor) */}
          {isBlinking ? (
            // Blinking Happy Curve (^_^)
            <g stroke="#FFFFFF" strokeWidth="3.2" strokeLinecap="round" fill="none">
              <path d="M51 68 Q58 62 65 68" />
              <path d="M95 68 Q102 62 109 68" />
            </g>
          ) : (
            // Open Interactive Eyes Tracking Cursor
            <g style={{ transform: `translate(${pupilOffset.x}px, ${pupilOffset.y}px)`, transition: "transform 0.04s ease-out" }}>
              {/* Left Eye */}
              <circle cx="58" cy="65" r="5.2" fill="#FFFFFF" />
              <circle cx="58.5" cy="65.5" r="3.2" fill="#0f172a" />
              <circle cx="59.8" cy="63.8" r="1.6" fill="#FFFFFF" />

              {/* Right Eye */}
              <circle cx="102" cy="65" r="5.2" fill="#FFFFFF" />
              <circle cx="101.5" cy="65.5" r="3.2" fill="#0f172a" />
              <circle cx="102.8" cy="63.8" r="1.6" fill="#FFFFFF" />
            </g>
          )}

          {/* Snout & Nose & Smile (Follows cursor slightly) */}
          <g style={{ transform: `translate(${headTilt.x * 0.5}px, ${headTilt.y * 0.5}px)` }}>
            {/* Cute Black Triangle Nose */}
            <path
              d="M74 78 Q80 75 86 78 Q80 84 74 78 Z"
              fill="#0f172a"
            />
            {/* Sweet Smiling Mouth */}
            <path
              d="M80 81 V86 M80 86 Q73 91 68 87 M80 86 Q87 91 92 87"
              stroke="#0f172a"
              strokeWidth="3.6"
              strokeLinecap="round"
              fill="none"
            />
          </g>
        </g>

        {/* 4. Cute Paws Resting on the Hole Rim */}
        {withHole && (
          <g>
            <ellipse cx="48" cy="112" rx="12" ry="8.5" fill="#0f172a" stroke="#FFFFFF" strokeWidth="1.5" />
            <ellipse cx="112" cy="112" rx="12" ry="8.5" fill="#0f172a" stroke="#FFFFFF" strokeWidth="1.5" />
            {/* Claws / toe pads */}
            <circle cx="43" cy="112" r="2.2" fill="#334155" opacity="0.6" />
            <circle cx="48" cy="110.5" r="2.2" fill="#334155" opacity="0.6" />
            <circle cx="53" cy="112" r="2.2" fill="#334155" opacity="0.6" />
            <circle cx="107" cy="112" r="2.2" fill="#334155" opacity="0.6" />
            <circle cx="112" cy="110.5" r="2.2" fill="#334155" opacity="0.6" />
            <circle cx="117" cy="112" r="2.2" fill="#334155" opacity="0.6" />
          </g>
        )}
      </svg>
    </div>
  );
};
