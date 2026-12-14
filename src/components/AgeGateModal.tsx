"use client";

interface AgeGateModalProps {
  open: boolean;
  onConfirm: () => void;
}

export function AgeGateModal({ open, onConfirm }: AgeGateModalProps) {
  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="age-gate-title"
      className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto p-4 bg-obsidian/90 backdrop-blur-xl"
    >
      <div className="relative my-auto max-w-lg w-full rounded-3xl border silk-border glass-boudoir p-6 sm:p-10 text-center shadow-[0_30px_90px_rgba(0,0,0,0.85)] overflow-hidden">
        <div className="pointer-events-none absolute -top-24 left-1/2 -translate-x-1/2 h-48 w-64 rounded-full bg-crimson/30 blur-3xl" />

        <div className="relative">
          <span className="inline-flex items-center gap-2 rounded-full border border-champagne/30 bg-oxblood/60 px-3.5 py-1 text-xs uppercase tracking-[0.16em] text-champagne sm:tracking-[0.24em]">
            21+ Adults Only Sanctuary
          </span>

          <h2
            id="age-gate-title"
            className="mt-5 font-serif text-3xl sm:text-4xl italic text-blush leading-tight"
          >
            Enter <span className="text-champagne not-italic">Raw Desire</span>
          </h2>

          <p className="mt-4 text-base leading-relaxed text-muted-rose sm:text-lg">
            This private lounge connects consenting adults with verified models
            for encrypted 1-on-1 sessions. By entering, you confirm you are at
            least 21 years old and
            consent to viewing adult-oriented themes.
          </p>

          <div className="mt-8 flex flex-col sm:flex-row gap-3 justify-center">
            <button
              type="button"
              onClick={onConfirm}
              className="rounded-full bg-linear-to-r from-crimson via-scarlet to-rose-700 px-7 py-3 text-sm font-semibold uppercase tracking-[0.14em] text-white shadow-[0_0_28px_rgba(225,29,72,0.5)] hover:shadow-[0_0_38px_rgba(225,29,72,0.75)] transition-all cursor-pointer sm:tracking-[0.2em]"
            >
              I am 21+ • Enter Lounge
            </button>
            <a
              href="https://www.google.com"
              className="rounded-full border silk-border px-6 py-3 text-sm uppercase tracking-[0.12em] text-muted-rose hover:text-blush hover:border-champagne/40 transition-colors sm:tracking-[0.18em]"
            >
              Leave Site
            </a>
          </div>

          <p className="mt-6 text-xs leading-relaxed text-muted-rose/70 sm:text-sm">
            Zero tracking cookies • Discreet billing descriptor • End-to-end
            private rooms
          </p>
        </div>
      </div>
    </div>
  );
}
