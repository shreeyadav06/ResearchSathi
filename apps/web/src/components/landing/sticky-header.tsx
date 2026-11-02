"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Menu, X } from "lucide-react";
import { APP_CONFIG } from "@/lib/config";

export function RabbitLogoGlyph({ className = "w-6 h-6" }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 32 32"
      fill="currentColor"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      {/* ResearchRabbit minimalist rabbit head & tall folded ears glyph */}
      <path d="M12 2C11 2 10.2 2.8 10.2 3.8V13.2C9.2 13.9 8.2 14.8 7.5 16C6.5 17.7 6 19.8 6 22C6 26.4 9.6 30 14 30C18.4 30 22 26.4 22 22C22 19.8 21.5 17.7 20.5 16C19.8 14.8 18.8 13.9 17.8 13.2V3.8C17.8 2.8 17 2 16 2C15.2 2 14.6 2.5 14.3 3.2L14 4L13.7 3.2C13.4 2.5 12.8 2 12 2ZM11.8 5.5H12.2V12H11.8V5.5ZM15.8 5.5H16.2V12H15.8V5.5ZM14 16C17.3 16 20 18.7 20 22C20 25.3 17.3 28 14 28C10.7 28 8 25.3 8 22C8 18.7 10.7 16 14 16ZM11 20.5C10.4 20.5 10 20.9 10 21.5C10 22.1 10.4 22.5 11 22.5C11.6 22.5 12 22.1 12 21.5C12 20.9 11.6 20.5 11 20.5ZM17 20.5C16.4 20.5 16 20.9 16 21.5C16 22.1 16.4 22.5 17 22.5C17.6 22.5 18 22.1 18 21.5C18 20.9 17.6 20.5 17 20.5Z" />
    </svg>
  );
}

export function StickyHeader() {
  const pathname = usePathname();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  return (
    <header className="sticky top-0 z-50 h-[46px] bg-[#fafaf9]/90 backdrop-blur-md border-b border-[#e5e5e5] px-4 sm:px-6 lg:px-8 flex items-center justify-between">
      {/* Brand Cluster */}
      <div className="flex items-center gap-8">
        <Link
          href="/"
          className="flex items-center gap-2 group transition-transform active:scale-95"
          aria-label="ResearchRabbit Homepage"
        >
          <div className="w-7 h-7 rounded-lg bg-black text-white flex items-center justify-center p-1">
            <RabbitLogoGlyph className="w-5 h-5 text-white" />
          </div>
          <span className="text-base font-extrabold tracking-tight text-gray-950">
            {APP_CONFIG.appName}
          </span>
        </Link>

        {/* Desktop Nav Links */}
        <nav className="hidden md:flex items-center gap-6" aria-label="Main Navigation">
          {APP_CONFIG.navLinks.map((link) => {
            const isActive =
              link.href === pathname ||
              (link.href.startsWith("/#") && pathname === "/" && false);

            return (
              <Link
                key={link.label}
                href={link.href}
                className={`text-xs font-semibold transition-colors ${
                  isActive
                    ? "text-black border-b-2 border-black pb-0.5"
                    : "text-gray-600 hover:text-black"
                }`}
              >
                {link.label}
              </Link>
            );
          })}
        </nav>
      </div>

      {/* Desktop Auth Buttons */}
      <div className="hidden md:flex items-center gap-3">
        <Link
          href="/login"
          className="px-3 py-1.5 text-xs font-semibold text-gray-700 hover:text-black transition-colors rounded-full hover:bg-gray-100"
        >
          Log In
        </Link>
        <Link
          href="/signup"
          className="px-4 py-1.5 text-xs font-semibold text-white bg-black hover:bg-gray-800 rounded-full shadow-rr-s transition-all hover:shadow-rr-m active:scale-95"
        >
          Sign Up Free
        </Link>
      </div>

      {/* Mobile Hamburger Toggle */}
      <div className="flex md:hidden items-center">
        <button
          onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
          aria-label={mobileMenuOpen ? "Close menu" : "Open menu"}
          className="p-1.5 text-gray-700 hover:text-black rounded-lg hover:bg-gray-100 transition-colors"
        >
          {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
        </button>
      </div>

      {/* Mobile Drawer Panel */}
      {mobileMenuOpen && (
        <div className="md:hidden absolute top-[46px] left-0 right-0 bg-[#fafaf9] border-b border-gray-200 shadow-rr-m py-4 px-6 flex flex-col gap-4 animate-in fade-in slide-in-from-top-2 duration-150">
          <nav className="flex flex-col gap-3">
            {APP_CONFIG.navLinks.map((link) => (
              <Link
                key={link.label}
                href={link.href}
                onClick={() => setMobileMenuOpen(false)}
                className="text-sm font-semibold text-gray-800 hover:text-black py-1"
              >
                {link.label}
              </Link>
            ))}
          </nav>
          <div className="pt-2 border-t border-gray-200 flex flex-col gap-2">
            <Link
              href="/login"
              onClick={() => setMobileMenuOpen(false)}
              className="w-full text-center py-2 text-xs font-semibold text-gray-800 border border-gray-300 rounded-full hover:bg-gray-100"
            >
              Log In
            </Link>
            <Link
              href="/signup"
              onClick={() => setMobileMenuOpen(false)}
              className="w-full text-center py-2 text-xs font-semibold text-white bg-black hover:bg-gray-800 rounded-full shadow-rr-s"
            >
              Sign Up Free
            </Link>
          </div>
        </div>
      )}
    </header>
  );
}
