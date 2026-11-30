"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Menu, X } from "lucide-react";
import { APP_CONFIG } from "@/lib/config";
import { PandaMascot } from "@/components/common/PandaMascot";
import { ThemeSwitcher } from "@/components/theme/ThemeSwitcher";

export function RabbitLogoGlyph({ className = "w-6 h-6" }: { className?: string }) {
  return <PandaMascot size={26} withHole={false} interactive={true} className={className} />;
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
          className="flex items-center gap-2.5 group transition-transform active:scale-95"
          aria-label="ResearchSathi Homepage"
        >
          <div className="w-8 h-8 rounded-lg bg-[#e2f3ea] flex items-center justify-center p-0.5 overflow-hidden shadow-sm">
            <PandaMascot size={28} withHole={false} interactive={true} />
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

      {/* Right Action Cluster */}
      <div className="hidden md:flex items-center gap-3">
        <ThemeSwitcher compact />
        <Link
          href="/login"
          className="px-3.5 py-1.5 text-xs font-semibold text-gray-700 hover:text-black hover:bg-gray-100 rounded-full transition-colors"
        >
          Log In
        </Link>
        <Link
          href="/signup"
          className="px-4 py-1.5 text-xs font-bold text-white bg-black hover:bg-gray-800 rounded-full shadow-sm transition-all"
        >
          Sign Up Free
        </Link>
        <Link
          href="/app"
          className="px-4 py-1.5 text-xs font-bold text-emerald-800 bg-[#e2f3ea] hover:bg-[#d1eedd] rounded-full border border-emerald-300 transition-colors"
        >
          Open App
        </Link>
      </div>

      {/* Mobile Hamburger Trigger */}
      <div className="flex md:hidden items-center">
        <button
          type="button"
          onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
          className="p-1.5 text-gray-700 hover:text-black rounded-lg focus:outline-none"
          aria-expanded={mobileMenuOpen}
          aria-label="Toggle Navigation Menu"
        >
          {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
        </button>
      </div>

      {/* Mobile Dropdown Panel */}
      {mobileMenuOpen && (
        <div className="absolute top-[46px] left-0 w-full bg-[#fafaf9] border-b border-gray-200 p-4 shadow-lg flex flex-col gap-3 md:hidden animate-in slide-in-from-top-2 duration-150">
          {APP_CONFIG.navLinks.map((link) => (
            <Link
              key={link.label}
              href={link.href}
              onClick={() => setMobileMenuOpen(false)}
              className="text-sm font-semibold text-gray-800 hover:text-black py-1 border-b border-gray-100"
            >
              {link.label}
            </Link>
          ))}
          <div className="pt-2 flex flex-col gap-2">
            <Link
              href="/login"
              onClick={() => setMobileMenuOpen(false)}
              className="w-full text-center py-2 text-xs font-semibold text-gray-700 hover:bg-gray-100 rounded-lg"
            >
              Log In
            </Link>
            <Link
              href="/signup"
              onClick={() => setMobileMenuOpen(false)}
              className="w-full text-center py-2 text-xs font-bold text-white bg-black hover:bg-gray-800 rounded-lg shadow-sm"
            >
              Sign Up Free
            </Link>
          </div>
        </div>
      )}
    </header>
  );
}
