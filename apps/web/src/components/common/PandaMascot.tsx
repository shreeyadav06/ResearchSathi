"use client";

import React, { useState, useEffect, useRef, useCallback } from "react";

interface PandaMascotProps {
  size?: number | string;
  className?: string;
  interactive?: boolean; // When true, smoothly tilts, tracks cursor with eyes & reacts to click
  onClick?: () => void;
  speechBubble?: string;
  showSpeechOnHover?: boolean;
  withHole?: boolean;
}

const SCHOLAR_QUOTES = [
  "Hi! I'm your ResearchSathi copilot! 🐼",
  "Zero hallucinations, 100% verified citations! 🎯",
  "Tectonic compiles your LaTeX in milliseconds! ⚡",
  "Click 'Workspace' to explore paper citation graphs! 📚",
  "Need help with your literature synthesis? Ask me! ✨",
  "Multilingual embeddings active across 50+ languages! 🌐",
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
  const [eyeOffset, setEyeOffset] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [isHovered, setIsHovered] = useState<boolean>(false);
  const [isBlinking, setIsBlinking] = useState<boolean>(false);
  const [isBouncing, setIsBouncing] = useState<boolean>(false);
  const [sparkles, setSparkles] = useState<SparkleParticle[]>([]);
  const [activeSpeech, setActiveSpeech] = useState<string | null>(speechBubble || null);
  const quoteIndexRef = useRef<number>(0);

  const numSize = typeof size === "number" ? size : parseInt(size as string, 10) || 48;

  // 1. Natural periodic idle blinking
  useEffect(() => {
    if (!interactive) return;

    const blinkInterval = setInterval(() => {
      setIsBlinking(true);
      setTimeout(() => setIsBlinking(false), 160);
    }, 4200 + Math.random() * 2000);

    return () => clearInterval(blinkInterval);
  }, [interactive]);

  // 2. Smooth cursor tracking (Head 3D tilt + Eye pupils vector tracking)
  useEffect(() => {
    if (!interactive) return;

    let rafId: number;
    let targetTiltX = 0;
    let targetTiltY = 0;
    let targetTiltZ = 0;
    let targetEyeX = 0;
    let targetEyeY = 0;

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
        targetEyeX = 0;
        targetEyeY = 0;
        return;
      }

      const angle = Math.atan2(deltaY, deltaX);

      // 3D Perspective Tilt (max 15 deg)
      const maxTilt = 15;
      const tiltFactor = Math.min(maxTilt, distance / 35);
      targetTiltY = Math.cos(angle) * tiltFactor;
      targetTiltX = -Math.sin(angle) * tiltFactor * 0.7;
      targetTiltZ = (deltaX / window.innerWidth) * 4;

      // Eye pupil offset (clamped to max eye patch displacement: 12% of mascot size)
      const maxEyeDisplacement = Math.max(2, numSize * 0.045);
      const eyeClamped = Math.min(maxEyeDisplacement, distance / 40);
      targetEyeX = Math.cos(angle) * eyeClamped;
      targetEyeY = Math.sin(angle) * eyeClamped;

      if (!rafId) {
        rafId = requestAnimationFrame(updateMotion);
      }
    };

    const updateMotion = () => {
      setTilt({ x: targetTiltX, y: targetTiltY, z: targetTiltZ });
      setEyeOffset({ x: targetEyeX, y: targetEyeY });
      rafId = 0;
    };

    window.addEventListener("mousemove", handleMouseMove, { passive: true });

    return () => {
      window.removeEventListener("mousemove", handleMouseMove);
      if (rafId) cancelAnimationFrame(rafId);
    };
  }, [interactive, numSize]);

  // 3. Click interaction: Squish-and-hop physics, sparkle burst, rotating quote
  const handleClick = useCallback(
    (e: React.MouseEvent) => {
      if (onClick) onClick();

      // Trigger bounce physics
      setIsBouncing(true);
      setTimeout(() => setIsBouncing(false), 600);

      // Trigger sparkle burst
      const icons = ["✨", "⭐", "💡", "📚", "🐼"];
      const newSparkles: SparkleParticle[] = Array.from({ length: 4 }).map((_, i) => ({
        id: Date.now() + i,
        x: (Math.random() - 0.5) * 40,
        y: -15 - Math.random() * 30,
        icon: icons[Math.floor(Math.random() * icons.length)],
      }));
      setSparkles(newSparkles);
      setTimeout(() => setSparkles([]), 900);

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
        setEyeOffset({ x: 0, y: 0 });
      }}
      className={`relative inline-flex items-center justify-center select-none cursor-pointer group ${className}`}
      style={{
        width: `${numSize}px`,
        height: `${numSize}px`,
      }}
      role="button"
      tabIndex={0}
      aria-label="ResearchSathi Mascot Panda"
      title="ResearchSathi Scholar Panda (Click to interact!)"
    >
      {/* Floating Sparkles on Click */}
      {sparkles.map((sp) => (
        <span
          key={sp.id}
          className="absolute pointer-events-none text-xs animate-out fade-out slide-out-to-top duration-700 z-50 select-none"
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
          {activeSpeech || speechBubble || "Research Assistant Ready! 🐼"}
          <div className="absolute top-full left-1/2 -translate-x-1/2 w-0 h-0 border-x-4 border-x-transparent border-t-4 border-t-slate-900" />
        </div>
      )}

      {/* 3D Tilted Mascot Container with Squish-and-Hop Spring Bounce */}
      <div
        className="relative w-full h-full flex items-center justify-center transition-all duration-150 ease-out"
        style={{
          transform: `perspective(500px) rotateX(${tilt.x}deg) rotateY(${tilt.y}deg) rotateZ(${tilt.z}deg) ${
            isBouncing ? "scale(1.22) translateY(-6px)" : isHovered ? "scale(1.08)" : "scale(1)"
          }`,
          filter: isHovered
            ? "drop-shadow(0 6px 14px rgba(13, 148, 136, 0.28))"
            : "drop-shadow(0 2px 5px rgba(0, 0, 0, 0.08))",
        }}
      >
        {/* Base Panda Mascot PNG */}
        <img
          src="/mascot-panda.png"
          alt="ResearchSathi Mascot Panda"
          width={numSize}
          height={numSize}
          className="w-full h-full object-contain pointer-events-none"
          loading="eager"
        />

        {/* Dynamic Eye Tracking Overlays */}
        {interactive && (
          <div className="absolute inset-0 pointer-events-none overflow-hidden">
            {/* Left Eye Tracking Pupil */}
            <div
              className="absolute rounded-full transition-transform duration-75 ease-out"
              style={{
                left: "41.6%",
                top: "48.3%",
                width: `${Math.max(4, numSize * 0.08)}px`,
                height: `${Math.max(4, numSize * 0.08)}px`,
                marginLeft: `-${Math.max(2, numSize * 0.04)}px`,
                marginTop: `-${Math.max(2, numSize * 0.04)}px`,
                transform: isBlinking
                  ? "scaleY(0.1)"
                  : `translate(${eyeOffset.x}px, ${eyeOffset.y}px)`,
                backgroundColor: "#0f172a",
                boxShadow: "0 0 2px rgba(255, 255, 255, 0.8) inset",
              }}
            >
              {/* Glossy Catchlight Dot */}
              <div
                className="absolute w-1/3 h-1/3 rounded-full bg-white"
                style={{ top: "15%", left: "20%" }}
              />
            </div>

            {/* Right Eye Tracking Pupil */}
            <div
              className="absolute rounded-full transition-transform duration-75 ease-out"
              style={{
                left: "58.4%",
                top: "48.3%",
                width: `${Math.max(4, numSize * 0.08)}px`,
                height: `${Math.max(4, numSize * 0.08)}px`,
                marginLeft: `-${Math.max(2, numSize * 0.04)}px`,
                marginTop: `-${Math.max(2, numSize * 0.04)}px`,
                transform: isBlinking
                  ? "scaleY(0.1)"
                  : `translate(${eyeOffset.x}px, ${eyeOffset.y}px)`,
                backgroundColor: "#0f172a",
                boxShadow: "0 0 2px rgba(255, 255, 255, 0.8) inset",
              }}
            >
              {/* Glossy Catchlight Dot */}
              <div
                className="absolute w-1/3 h-1/3 rounded-full bg-white"
                style={{ top: "15%", left: "20%" }}
              />
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
