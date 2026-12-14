"use client";

import { useState } from "react";

interface NavbarProps {
  liveCount: number;
  onQuickBook: () => void;
}

export function Navbar({ liveCount, onQuickBook }: NavbarProps) {
  const [mobileOpen, setMobileOpen] = useState(false);

  return (
    <header className="fixed top-0 inset-x-0 z-40 px-4 sm:px-6 pt-4">
      <nav
        aria-label="Primary Navigation"
        className="mx-auto max-w-7xl rounded-2xl border silk-border glass-boudoir px-5 py-3.5 shadow-[0_18px_50px_rgba(0,0,0,0.65)]"
      >
        <div className="flex items-center justify-between gap-4">
          <a href="#top" className="flex items-center gap-3 group">
            <span className="flex h-9 w-9 items-center justify-center rounded-full border border-champagne/35 bg-linear-to-br from-crimson/40 to-oxblood text-champagne font-serif italic text-lg shadow-inner transition-transform duration-300 group-hover:scale-105">
              R
            </span>
            <div className="flex flex-col">
              <span className="font-serif text-xl tracking-[0.18em] text-blush uppercase leading-none">
                Raw Desire
              </span>
              <span className="text-[10px] tracking-[0.26em] text-champagne/75 uppercase mt-1">
                Private Velvet Lounge • 21+
              </span>
            </div>
          </a>

          <div className="hidden md:flex items-center gap-7 text-sm text-muted-rose">
            <a
              href="#models"
              className="hover:text-champagne transition-colors"
            >
              Muses
            </a>
            <a
              href="#experiences"
              className="hover:text-champagne transition-colors"
            >
              Private Sessions
            </a>
            <a
              href="#discretion"
              className="hover:text-champagne transition-colors"
            >
              Discretion
            </a>
            <a href="#vip" className="hover:text-champagne transition-colors">
              VIP Concierge
            </a>
            <a href="#faq" className="hover:text-champagne transition-colors">
              FAQ
            </a>
          </div>

          <div className="hidden md:flex items-center gap-3">
            <a
              href="#models"
              className="inline-flex items-center gap-2 rounded-full border border-crimson/40 bg-crimson/10 px-3.5 py-1.5 text-xs font-medium text-blush hover:bg-crimson/20 transition-colors"
            >
              <span className="relative flex h-2 w-2">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-scarlet opacity-75" />
                <span className="relative inline-flex rounded-full h-2 w-2 bg-scarlet" />
              </span>
              {liveCount} Live Now
            </a>
            <a
              href="/auth"
              className="rounded-full border silk-border px-4 py-2 text-xs font-medium text-blush transition-colors hover:border-champagne/40 hover:text-champagne"
            >
              Sign in
            </a>
            <button
              type="button"
              onClick={onQuickBook}
              className="rounded-full bg-linear-to-r from-crimson via-scarlet to-rose-700 px-5 py-2 text-xs font-semibold tracking-wider uppercase text-white shadow-[0_0_24px_rgba(225,29,72,0.45)] hover:shadow-[0_0_32px_rgba(225,29,72,0.7)] transition-all cursor-pointer"
            >
              Book Private Session
            </button>
          </div>

          <button
            type="button"
            onClick={() => setMobileOpen((prev) => !prev)}
            aria-expanded={mobileOpen}
            aria-label="Toggle Menu"
            className="md:hidden rounded-lg border silk-border px-3 py-2 text-xs uppercase tracking-widest text-champagne"
          >
            {mobileOpen ? "Close" : "Menu"}
          </button>
        </div>

        {mobileOpen && (
          <div className="md:hidden mt-4 pt-4 border-t silk-border flex flex-col gap-3 text-sm text-muted-rose">
            <a
              href="#models"
              onClick={() => setMobileOpen(false)}
              className="py-1.5 hover:text-champagne"
            >
              Curated Muses ({liveCount} Live)
            </a>
            <a
              href="#experiences"
              onClick={() => setMobileOpen(false)}
              className="py-1.5 hover:text-champagne"
            >
              Private Sessions
            </a>
            <a
              href="#discretion"
              onClick={() => setMobileOpen(false)}
              className="py-1.5 hover:text-champagne"
            >
              Discretion & Privacy
            </a>
            <a
              href="#vip"
              onClick={() => setMobileOpen(false)}
              className="py-1.5 hover:text-champagne"
            >
              VIP Concierge
            </a>
            <a
              href="/auth"
              onClick={() => setMobileOpen(false)}
              className="py-1.5 hover:text-champagne"
            >
              Sign in
            </a>
            <button
              type="button"
              onClick={() => {
                setMobileOpen(false);
                onQuickBook();
              }}
              className="mt-2 w-full rounded-full bg-linear-to-r from-crimson to-scarlet py-2.5 text-xs font-semibold uppercase tracking-widest text-white"
            >
              Book Private Session
            </button>
          </div>
        )}
      </nav>
    </header>
  );
}
