"use client";

import React, { useState, useEffect, useRef } from "react";
import Image from "next/image";

interface PandaMascotProps {
  size?: number | string;
  className?: string;
  interactive?: boolean; // When true, smoothly tilts towards cursor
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
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const [tilt, setTilt] = useState<{ x: number; y: number; z: number }>({ x: 0, y: 0, z: 0 });
  const [isHovered, setIsHovered] = useState<boolean>(false);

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

  return (
    <div
      ref={containerRef}
      onClick={onClick}
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => {
        setIsHovered(false);
        setTilt({ x: 0, y: 0, z: 0 });
      }}
      className={`relative inline-flex items-center justify-center select-none pointer-events-auto ${className}`}
      style={{
        width: `${numSize}px`,
        height: `${numSize}px`,
      }}
      aria-label="ResearchSathi Mascot Panda"
    >
      {/* 3D Tilted Mascot Container */}
      <div
        className="relative w-full h-full flex items-center justify-center transition-all duration-150 ease-out pointer-events-none"
        style={{
          transform: `perspective(500px) rotateX(${tilt.x}deg) rotateY(${tilt.y}deg) rotateZ(${tilt.z}deg) ${
            isHovered ? "scale(1.04)" : "scale(1)"
          }`,
          filter: isHovered
            ? "drop-shadow(0 4px 12px rgba(15, 23, 42, 0.08))"
            : "drop-shadow(0 2px 4px rgba(0, 0, 0, 0.04))",
        }}
      >
        {/* Base Panda Mascot PNG - Clean, authentic smiling crescent eyes (^ ^) */}
        <Image
          src="/mascot-panda.png"
          alt="ResearchSathi Mascot Panda"
          width={numSize}
          height={numSize}
          className="w-full h-full object-contain pointer-events-none"
          priority
        />
      </div>
    </div>
  );
};
