"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Menu, X } from "lucide-react";
import { APP_CONFIG } from "@/lib/config";
import { PandaMascot } from "@/components/common/PandaMascot";

export function StickyHeader() {
  const pathname = usePathname();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  return (
    <header className="sticky top-0 z-50 h-[54px] bg-[#EEE4D1] border-b-[3px] border-[#141413] px-4 sm:px-6 lg:px-8 flex items-center justify-between">
      {/* Brand Cluster */}
      <div className="flex items-center gap-8">
        <Link
          href="/"
          className="flex items-center gap-2.5 group transition-transform active:scale-95"
          aria-label="ResearchSathi Homepage"
        >
          <PandaMascot size={32} variant="logo" interactive={true} decorative />
          <span className="text-base font-extrabold tracking-tight text-[#141413] leading-none">
            {APP_CONFIG.appName}
          </span>
        </Link>

        {/* Desktop Nav Links */}
        <nav className="hidden md:flex items-center gap-6" aria-label="Main Navigation">
          {APP_CONFIG.navLinks.map((link) => {
            const isActive = link.href === pathname;

            return (
              <Link
                key={link.label}
                href={link.href}
                className={`text-xs font-extrabold transition-colors ${
                  isActive
                    ? "text-[#C4452D] border-b-2 border-[#C4452D] pb-0.5"
                    : "text-[#141413] hover:text-[#C4452D]"
                }`}
              >
                {link.label}
              </Link>
            );
          })}
        </nav>
      </div>

      {/* Right Action Cluster */}
      <div className="hidden md:flex items-center gap-2.5">
        <Link
          href="/login"
          className="nb-btn nb-btn-surface px-3.5 py-1.5 text-xs"
        >
          Log In
        </Link>
        <Link
          href="/signup"
          className="nb-btn nb-btn-primary px-4 py-1.5 text-xs"
        >
          Sign Up Free
        </Link>
        <Link
          href="/app"
          className="nb-btn nb-btn-dark px-4 py-1.5 text-xs"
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
        <div className="absolute top-[54px] left-0 w-full bg-[#EEE4D1] border-b-[3px] border-[#141413] p-4 shadow-[0_4px_0_#141413] flex flex-col gap-3 md:hidden animate-in slide-in-from-top-2 duration-150">
          {APP_CONFIG.navLinks.map((link) => (
            <Link
              key={link.label}
              href={link.href}
              onClick={() => setMobileMenuOpen(false)}
              className="text-sm font-bold text-[#141413] hover:text-[#C4452D] py-1.5 border-b border-[#141413]/20"
            >
              {link.label}
            </Link>
          ))}
          <div className="pt-2 flex flex-col gap-2">
            <Link
              href="/login"
              onClick={() => setMobileMenuOpen(false)}
              className="nb-btn w-full text-center py-2 text-xs"
            >
              Log In
            </Link>
            <Link
              href="/signup"
              onClick={() => setMobileMenuOpen(false)}
              className="nb-btn nb-btn-primary w-full text-center py-2 text-xs"
            >
              Sign Up Free
            </Link>
          </div>
        </div>
      )}
    </header>
  );
}
