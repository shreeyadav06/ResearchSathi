"use client";

import React, { useState, useEffect, useRef, useCallback } from "react";

interface PandaMascotProps {
  size?: number | string;
  className?: string;
  interactive?: boolean; // When true, smoothly tilts towards cursor & reacts to click
  onClick?: () => void;
  speechBubble?: string;
  showSpeechOnHover?: boolean;
  withHole?: boolean;
}

const SCHOLAR_QUOTES = [
  "ResearchSathi copilot online. Ready to synthesize literature.",
  "Zero hallucinations with cross-encoder NLI verification.",
  "Tectonic engine active. Compiling LaTeX in milliseconds.",
  "Cross-lingual dense retrieval active across 50+ languages.",
  "Explore multi-paper citation networks on the canvas.",
  "Draft publication-grade manuscripts with automatic citations.",
];

interface SparkleParticle {
  id: number;
  x: number;
  y: number;
  icon: string;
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
  const [tilt, setTilt] = useState<{ x: number; y: number; z: number }>({ x: 0, y: 0, z: 0 });
  const [isHovered, setIsHovered] = useState<boolean>(false);
  const [isBouncing, setIsBouncing] = useState<boolean>(false);
  const [sparkles, setSparkles] = useState<SparkleParticle[]>([]);
  const [activeSpeech, setActiveSpeech] = useState<string | null>(speechBubble || null);
  const quoteIndexRef = useRef<number>(0);

  const numSize = typeof size === "number" ? size : parseInt(size as string, 10) || 48;

  // 1. Smooth cursor tracking (3D perspective head tilt & lean towards pointer)
  useEffect(() => {
    if (!interactive) return;

    let rafId: number;
    let targetTiltX = 0;
    let targetTiltY = 0;
    let targetTiltZ = 0;

    const handleMouseMove = (e: MouseEvent) => {
      if (!containerRef.current) return;
      const rect = containerRef.current.getBoundingClientRect();
      const centerX = rect.left + rect.width / 2;
      const centerY = rect.top + rect.height / 2;

      const deltaX = e.clientX - centerX;
      const deltaY = e.clientY - centerY;
      const distance = Math.hypot(deltaX, deltaY);

      if (distance === 0) {
        targetTiltX = 0;
        targetTiltY = 0;
        targetTiltZ = 0;
        return;
      }

      const angle = Math.atan2(deltaY, deltaX);

      // Natural 3D Perspective Tilt (max 14 deg)
      const maxTilt = 14;
      const tiltFactor = Math.min(maxTilt, distance / 40);
      targetTiltY = Math.cos(angle) * tiltFactor;
      targetTiltX = -Math.sin(angle) * tiltFactor * 0.7;
      targetTiltZ = (deltaX / window.innerWidth) * 3;

      if (!rafId) {
        rafId = requestAnimationFrame(updateMotion);
      }
    };

    const updateMotion = () => {
      setTilt({ x: targetTiltX, y: targetTiltY, z: targetTiltZ });
      rafId = 0;
    };

    window.addEventListener("mousemove", handleMouseMove, { passive: true });

    return () => {
      window.removeEventListener("mousemove", handleMouseMove);
      if (rafId) cancelAnimationFrame(rafId);
    };
  }, [interactive]);

  // 2. Click interaction: Squish-and-hop physics, sparkle burst, rotating scholar advice
  const handleClick = useCallback(
    (e: React.MouseEvent) => {
      if (onClick) onClick();

      // Trigger bounce physics
      setIsBouncing(true);
      setTimeout(() => setIsBouncing(false), 550);

      // Trigger subtle particle burst
      const icons = ["*", "+", "o", "."];
      const newSparkles: SparkleParticle[] = Array.from({ length: 4 }).map((_, i) => ({
        id: Date.now() + i,
        x: (Math.random() - 0.5) * 36,
        y: -12 - Math.random() * 24,
        icon: icons[i % icons.length],
      }));
      setSparkles(newSparkles);
      setTimeout(() => setSparkles([]), 800);

      // Rotate scholar advice speech bubble
      const nextQuote = SCHOLAR_QUOTES[quoteIndexRef.current % SCHOLAR_QUOTES.length];
      quoteIndexRef.current += 1;
      setActiveSpeech(nextQuote);

      // Auto-hide speech bubble after 3.8s
      setTimeout(() => {
        setActiveSpeech((curr) => (curr === nextQuote ? null : curr));
      }, 3800);
    },
    [onClick]
  );

  return (
    <div
      ref={containerRef}
      onClick={handleClick}
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => {
        setIsHovered(false);
        setTilt({ x: 0, y: 0, z: 0 });
      }}
      className={`relative inline-flex items-center justify-center select-none cursor-pointer group ${className}`}
      style={{
        width: `${numSize}px`,
        height: `${numSize}px`,
      }}
      role="button"
      tabIndex={0}
      aria-label="ResearchSathi Mascot Panda"
      title="ResearchSathi Scholar Panda (Click to interact)"
    >
      {/* Floating Sparkles on Click */}
      {sparkles.map((sp) => (
        <span
          key={sp.id}
          className="absolute pointer-events-none text-xs font-bold text-teal-600 animate-out fade-out slide-out-to-top duration-700 z-50 select-none"
          style={{
            transform: `translate(${sp.x}px, ${sp.y}px)`,
          }}
        >
          {sp.icon}
        </span>
      ))}

      {/* Speech Bubble Tooltip */}
      {(activeSpeech || (showSpeechOnHover && isHovered)) && (
        <div
          className="absolute -top-10 left-1/2 -translate-x-1/2 whitespace-nowrap px-3 py-1.5 rounded-full bg-slate-900 text-white text-[11px] font-medium tracking-tight shadow-xl z-50 pointer-events-none animate-in fade-in zoom-in-95 duration-200 border border-slate-700"
          style={{ letterSpacing: "0.2px" }}
        >
          {activeSpeech || speechBubble || "Research Assistant Ready"}
          <div className="absolute top-full left-1/2 -translate-x-1/2 w-0 h-0 border-x-4 border-x-transparent border-t-4 border-t-slate-900" />
        </div>
      )}

      {/* 3D Tilted Mascot Container with Squish-and-Hop Spring Bounce */}
      <div
        className="relative w-full h-full flex items-center justify-center transition-all duration-150 ease-out"
        style={{
          transform: `perspective(500px) rotateX(${tilt.x}deg) rotateY(${tilt.y}deg) rotateZ(${tilt.z}deg) ${
            isBouncing ? "scale(1.2) translateY(-6px)" : isHovered ? "scale(1.06)" : "scale(1)"
          }`,
          filter: isHovered
            ? "drop-shadow(0 4px 12px rgba(15, 23, 42, 0.12))"
            : "drop-shadow(0 2px 4px rgba(0, 0, 0, 0.06))",
        }}
      >
        {/* Base Panda Mascot PNG - Clean, authentic smiling crescent eyes (^ ^) */}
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
