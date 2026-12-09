"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { DURATIONS, SESSION_FORMATS, type ModelProfile } from "@/data/models";
import { ModelPortraitArt } from "./ModelPortraitArt";
import { getSession, setDocument } from "@/lib/firebase";

interface BookingModalProps {
  model: ModelProfile | null;
  onClose: () => void;
}

export function BookingModal({ model, onClose }: BookingModalProps) {
  const router = useRouter();
  const [formatId, setFormatId] = useState<string>(SESSION_FORMATS[0].id);
  const [durationMinutes, setDurationMinutes] = useState<number>(60);
  const [selectedSlot, setSelectedSlot] = useState<string>(
    model?.slots[0] ?? "22:30"
  );
  const [moodNotes, setMoodNotes] = useState<string>("");
  const [alias, setAlias] = useState<string>("");
  const [confirmedCode, setConfirmedCode] = useState<string | null>(null);
  const [bookingError, setBookingError] = useState("");

  useEffect(() => {
    if (!model) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [model, onClose]);

  if (!model) return null;

  const activeFormat =
    SESSION_FORMATS.find((f) => f.id === formatId) ?? SESSION_FORMATS[0];
  const activeDuration =
    DURATIONS.find((d) => d.minutes === durationMinutes) ?? DURATIONS[1];

  const estimatedTotal = Math.max(
    120,
    Math.round(model.baseRate30Min * activeDuration.multiplier) +
      activeFormat.surcharge
  );

  const handleConfirm = async (e: React.FormEvent) => {
    e.preventDefault();
    setBookingError("");
    try {
      const user = await getSession();
      if (!user || user.role !== "client" || user.status !== "active") {
        router.push("/auth");
        return;
      }
      const id = crypto.randomUUID();
      await setDocument("bookings", id, {
        clientUid: user.uid,
        museId: model.id,
        museName: model.name,
        slot: selectedSlot,
        format: activeFormat.id,
        durationMinutes: activeDuration.minutes,
        moodNotes,
        alias,
        estimatedTotal,
        status: "requested",
        createdAt: new Date().toISOString(),
      }, user);
      setConfirmedCode(`RD-${model.monogram}-${id.slice(0, 4).toUpperCase()}`);
    } catch (error) {
      setBookingError(error instanceof Error ? error.message : "Unable to submit your booking request.");
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="booking-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-md overflow-y-auto"
      onClick={onClose}
    >
      <div
        className="relative w-full max-w-4xl rounded-3xl border silk-border glass-boudoir shadow-[0_32px_100px_rgba(0,0,0,0.9)] overflow-hidden my-auto"
        onClick={(e) => e.stopPropagation()}
      >
        <button
          type="button"
          onClick={onClose}
          aria-label="Close booking concierge"
          className="absolute top-4 right-4 z-20 flex h-9 w-9 items-center justify-center rounded-full border silk-border bg-obsidian/80 text-muted-rose hover:text-blush hover:border-champagne/50 transition-colors cursor-pointer"
        >
          ✕
        </button>

        <div className="grid grid-cols-1 md:grid-cols-12">
          {/* Left Portrait & Profile Summary */}
          <div className="md:col-span-5 relative min-h-65 md:min-h-full border-b md:border-b-0 md:border-r silk-border">
            <ModelPortraitArt
              theme={model.theme}
              monogram={model.monogram}
              name={model.name}
              imageUrl={model.profileImage}
            />
            <div className="absolute inset-x-0 bottom-0 p-6 bg-linear-to-t from-obsidian via-obsidian/90 to-transparent">
              <div className="flex items-center gap-2 text-[11px] uppercase tracking-[0.2em] text-champagne">
                <span
                  className={`h-2 w-2 rounded-full ${
                    model.isLive ? "bg-scarlet animate-pulse" : "bg-champagne"
                  }`}
                />
                {model.status} • {model.city}
              </div>
              <h3
                id="booking-modal-title"
                className="mt-1 font-serif text-3xl text-blush"
              >
                {model.name}
              </h3>
              <p className="mt-2 text-xs leading-relaxed text-muted-rose">
                {model.bio}
              </p>

              <div className="mt-4 pt-3 border-t silk-border space-y-1.5 text-[11px] text-muted-rose">
                <p>
                  <span className="text-champagne">Atmosphere:</span>{" "}
                  {model.signatureMood}
                </p>
                <p>
                  <span className="text-champagne">Languages:</span>{" "}
                  {model.languages.join(", ")}
                </p>
                <p>
                  <span className="text-champagne">Etiquette:</span>{" "}
                  {model.boundaries}
                </p>
              </div>
            </div>
          </div>

          {/* Right Booking Form or Confirmation */}
          <div className="md:col-span-7 p-6 sm:p-8">
            {confirmedCode ? (
              <div className="flex h-full flex-col justify-center py-6 text-center">
                <span className="mx-auto inline-flex items-center gap-2 rounded-full border border-champagne/40 bg-champagne/10 px-4 py-1 text-[11px] uppercase tracking-[0.22em] text-champagne">
                  Booking Request Submitted
                </span>
                <h4 className="mt-5 font-serif text-3xl italic text-blush">
                  Your request with {model.name} has been sent for review.
                </h4>
                <p className="mt-3 text-sm text-muted-rose max-w-md mx-auto">
                  Your requested session time is{" "}
                  <span className="text-blush font-medium">{selectedSlot}</span>.
                </p>

                <div className="mt-6 rounded-2xl border silk-border bg-obsidian/70 p-5 text-left space-y-2.5 max-w-md mx-auto w-full">
                  <div className="flex justify-between text-xs">
                    <span className="text-muted-rose">Request reference</span>
                    <span className="font-mono text-champagne font-semibold">
                      {confirmedCode}
                    </span>
                  </div>
                  <div className="flex justify-between text-xs">
                    <span className="text-muted-rose">Experience</span>
                    <span className="text-blush">{activeFormat.label}</span>
                  </div>
                  <div className="flex justify-between text-xs">
                    <span className="text-muted-rose">Duration</span>
                    <span className="text-blush">{activeDuration.label}</span>
                  </div>
                  <div className="flex justify-between text-xs pt-2 border-t silk-border">
                    <span className="text-muted-rose">
                      Estimated total
                    </span>
                    <span className="text-champagne font-semibold">
                      ${estimatedTotal} USD
                    </span>
                  </div>
                </div>

                <p className="mt-4 text-[11px] text-muted-rose/75">
                  No payment is collected by this booking request.
                </p>

                <div className="mt-7 flex justify-center gap-3">
                  <button
                    type="button"
                    onClick={onClose}
                    className="rounded-full bg-linear-to-r from-crimson to-scarlet px-7 py-2.5 text-xs font-semibold uppercase tracking-widest text-white cursor-pointer"
                  >
                    Return to Lounge
                  </button>
                </div>
              </div>
            ) : (
              <form onSubmit={handleConfirm} className="space-y-5">
                {bookingError && <p role="alert" className="rounded-xl border border-scarlet/40 bg-crimson/20 p-3 text-xs text-blush">{bookingError}</p>}
                <div>
                  <span className="text-[11px] uppercase tracking-[0.22em] text-champagne">
                    Private Session Concierge
                  </span>
                  <h4 className="mt-1 font-serif text-2xl text-blush">
                    Tailor Your Encounter
                  </h4>
                </div>

                {/* Experience Format */}
                <div>
                  <label className="block text-xs uppercase tracking-wider text-muted-rose mb-2">
                    Session Format
                  </label>
                  <div className="grid grid-cols-1 gap-2">
                    {SESSION_FORMATS.map((fmt) => {
                      const active = formatId === fmt.id;
                      return (
                        <button
                          key={fmt.id}
                          type="button"
                          onClick={() => setFormatId(fmt.id)}
                          className={`flex items-center justify-between rounded-xl border px-4 py-2.5 text-left transition-all cursor-pointer ${
                            active
                              ? "border-scarlet bg-crimson/20 text-blush"
                              : "silk-border bg-obsidian/50 text-muted-rose hover:border-champagne/40"
                          }`}
                        >
                          <div>
                            <div className="text-sm font-medium text-blush">
                              {fmt.label}
                            </div>
                            <div className="text-[11px] text-muted-rose">
                              {fmt.subtitle}
                            </div>
                          </div>
                          <span className="text-xs font-mono text-champagne">
                            {fmt.surcharge === 0
                              ? "Included"
                              : fmt.surcharge > 0
                              ? `+$${fmt.surcharge}`
                              : `-$${Math.abs(fmt.surcharge)}`}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Duration & Time Slot */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs uppercase tracking-wider text-muted-rose mb-2">
                      Duration
                    </label>
                    <div className="grid grid-cols-2 gap-2">
                      {DURATIONS.map((dur) => (
                        <button
                          key={dur.minutes}
                          type="button"
                          onClick={() => setDurationMinutes(dur.minutes)}
                          className={`rounded-xl border px-3 py-2 text-xs font-medium transition-all cursor-pointer ${
                            durationMinutes === dur.minutes
                              ? "border-champagne bg-champagne/15 text-champagne"
                              : "silk-border bg-obsidian/50 text-muted-rose hover:text-blush"
                          }`}
                        >
                          {dur.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs uppercase tracking-wider text-muted-rose mb-2">
                      Private Slot ({model.timezone})
                    </label>
                    <div className="grid grid-cols-2 gap-2">
                      {model.slots.map((slot) => (
                        <button
                          key={slot}
                          type="button"
                          onClick={() => setSelectedSlot(slot)}
                          className={`rounded-xl border px-2.5 py-2 text-xs font-medium truncate transition-all cursor-pointer ${
                            selectedSlot === slot
                              ? "border-scarlet bg-crimson/20 text-blush"
                              : "silk-border bg-obsidian/50 text-muted-rose hover:text-blush"
                          }`}
                        >
                          {slot}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                {/* Discreet Alias & Fantasy Brief */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label
                      htmlFor="guest-alias"
                      className="block text-xs uppercase tracking-wider text-muted-rose mb-1.5"
                    >
                      Private Alias (Optional)
                    </label>
                    <input
                      id="guest-alias"
                      type="text"
                      value={alias}
                      onChange={(e) => setAlias(e.target.value)}
                      placeholder="e.g. Julian"
                      className="w-full rounded-xl border silk-border bg-obsidian/70 px-3.5 py-2 text-sm text-blush placeholder:text-muted-rose/50 focus:border-champagne/60 focus:outline-none"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="mood-notes"
                      className="block text-xs uppercase tracking-wider text-muted-rose mb-1.5"
                    >
                      Attire / Atmosphere Cue
                    </label>
                    <input
                      id="mood-notes"
                      type="text"
                      value={moodNotes}
                      onChange={(e) => setMoodNotes(e.target.value)}
                      placeholder="Silk robe, dim red lighting..."
                      className="w-full rounded-xl border silk-border bg-obsidian/70 px-3.5 py-2 text-sm text-blush placeholder:text-muted-rose/50 focus:border-champagne/60 focus:outline-none"
                    />
                  </div>
                </div>

                {/* Checkout Summary */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pt-3 border-t silk-border">
                  <div>
                    <div className="text-[11px] uppercase tracking-wider text-muted-rose">
                      Estimated Session Total
                    </div>
                    <div className="flex items-baseline gap-2">
                      <span className="font-serif text-3xl text-champagne">
                        ${estimatedTotal}
                      </span>
                      <span className="text-xs text-muted-rose">
                        USD • Payment is not collected here
                      </span>
                    </div>
                  </div>

                  <button
                    type="submit"
                    className="rounded-full bg-linear-to-r from-crimson via-scarlet to-rose-700 px-7 py-3 text-xs font-semibold uppercase tracking-[0.18em] text-white shadow-[0_0_26px_rgba(225,29,72,0.5)] hover:shadow-[0_0_36px_rgba(225,29,72,0.75)] transition-all cursor-pointer"
                  >
                    Request Private Room
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
