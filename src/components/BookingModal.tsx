"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Image from "next/image";
import { DURATIONS, SESSION_FORMATS, type ModelProfile } from "@/data/models";
import { ModelPortraitArt } from "./ModelPortraitArt";
import { getSession } from "@/lib/firebase";
import { calculateBookingTotal } from "@/lib/booking-pricing";

interface CreatedBooking {
  id: string;
  estimatedTotal: number;
  bitcoinAmount?: string;
  bitcoinAddress?: string;
  bitcoinQrUrl?: string;
  bitcoinUsdRate?: number;
  bitcoinQuotedAt?: string;
}

interface BookingCreationResponse {
  bookingId?: string;
  estimatedTotal?: number;
  bitcoinAmount?: string;
  bitcoinAddress?: string;
  bitcoinQrUrl?: string;
  bitcoinUsdRate?: number;
  bitcoinQuotedAt?: string;
  error?: string;
}

interface BitcoinQuoteResponse extends Omit<CreatedBooking, "id"> {
  error?: string;
}

interface BookingModalProps {
  model: ModelProfile | null;
  onClose: () => void;
}

export function BookingModal({ model, onClose }: BookingModalProps) {
  const router = useRouter();
  const [formatId, setFormatId] = useState<string>(SESSION_FORMATS[0].id);
  const [durationMinutes, setDurationMinutes] = useState<number>(60);
  const [bookingType, setBookingType] = useState<"session" | "overnight">("session");
  const [overnightTime, setOvernightTime] = useState("22:00");
  const [cardPaymentAvailable, setCardPaymentAvailable] = useState<boolean | null>(null);
  const [paymentOptionsError, setPaymentOptionsError] = useState("");
  const [meetingDate, setMeetingDate] = useState("");
  const [paymentMethod, setPaymentMethod] = useState<"ccbill" | "bitcoin">("ccbill");
  const [selectedSlot, setSelectedSlot] = useState<string>(
    model?.slots[0] ?? "22:30"
  );
  const [moodNotes, setMoodNotes] = useState<string>("");
  const [alias, setAlias] = useState<string>("");
  const [contactPhone, setContactPhone] = useState("");
  const [contactEmail, setContactEmail] = useState("");
  const [hotelAddress, setHotelAddress] = useState("");
  const [createdBooking, setCreatedBooking] = useState<CreatedBooking | null>(null);
  const [bitcoinTxId, setBitcoinTxId] = useState("");
  const [bitcoinSubmitted, setBitcoinSubmitted] = useState(false);
  const [bitcoinCopyFeedback, setBitcoinCopyFeedback] = useState<{
    address: string;
    success: boolean;
  } | null>(null);
  const [bitcoinQuote, setBitcoinQuote] = useState<Omit<CreatedBooking, "id"> | null>(null);
  const [bitcoinQuoteKey, setBitcoinQuoteKey] = useState("");
  const [bitcoinQuoteError, setBitcoinQuoteError] = useState("");
  const [bitcoinQuoteErrorKey, setBitcoinQuoteErrorKey] = useState("");
  const [busy, setBusy] = useState(false);
  const [bookingError, setBookingError] = useState("");
  const modelId = model?.id;
  const bitcoinQuoteRequestKey = `${modelId ?? ""}:${bookingType}:${durationMinutes}:${formatId}`;

  useEffect(() => {
    if (!model) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [model, onClose]);

  useEffect(() => {
    let active = true;

    async function checkPaymentOptions() {
      try {
        const response = await fetch("/api/payments/options");
        const result = await response.json() as { cardPaymentAvailable?: boolean };
        if (!response.ok || typeof result.cardPaymentAvailable !== "boolean") {
          throw new Error("Unable to check card payment availability.");
        }
        if (!active) return;
        setCardPaymentAvailable(result.cardPaymentAvailable);
        if (!result.cardPaymentAvailable) setPaymentMethod("bitcoin");
      } catch (error) {
        if (!active) return;
        setCardPaymentAvailable(false);
        setPaymentOptionsError(error instanceof Error
          ? `${error.message} Please use Bitcoin if it is available.`
          : "Card payment availability could not be confirmed. Please use Bitcoin if it is available.");
        setPaymentMethod("bitcoin");
      }
    }

    void checkPaymentOptions();
    return () => { active = false; };
  }, []);

  useEffect(() => {
    if (!modelId || paymentMethod !== "bitcoin") return;
    let active = true;

    async function loadBitcoinQuote() {
      try {
        const user = await getSession();
        if (!user || user.role !== "client" || user.status !== "active") {
          throw new Error("Sign in with an active client account to view Bitcoin payment details.");
        }
        const response = await fetch("/api/payments/bitcoin/quote", {
          method: "POST",
          headers: {
            Authorization: `Bearer ${user.idToken}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            museId: modelId,
            bookingType,
            format: formatId,
            durationMinutes,
          }),
        });
        const result = await response.json() as BitcoinQuoteResponse;
        if (!response.ok || typeof result.estimatedTotal !== "number") {
          throw new Error(result.error ?? "Unable to load Bitcoin payment details.");
        }
        if (!active) return;
        setBitcoinQuote(result);
        setBitcoinQuoteKey(bitcoinQuoteRequestKey);
      } catch (error) {
        if (!active) return;
        setBitcoinQuoteError(error instanceof Error ? error.message : "Unable to load Bitcoin payment details.");
        setBitcoinQuoteErrorKey(bitcoinQuoteRequestKey);
      }
    }

    void loadBitcoinQuote();
    return () => { active = false; };
  }, [modelId, paymentMethod, bookingType, durationMinutes, formatId, bitcoinQuoteRequestKey]);

  if (!model) return null;

  const activeFormat =
    SESSION_FORMATS.find((f) => f.id === formatId) ?? SESSION_FORMATS[0];
  const activeDuration =
    DURATIONS.find((d) => d.minutes === durationMinutes) ?? DURATIONS[1];

  let estimatedTotal: number | null = null;
  let pricingError = "";
  try {
    estimatedTotal = calculateBookingTotal(
      { bookingPrice: model.baseRate30Min, overnightPrice: model.overnightPrice },
      {
        bookingType,
        durationMinutes: activeDuration.minutes,
        format: activeFormat.id,
      },
    );
  } catch (error) {
    pricingError = error instanceof Error ? error.message : "Unable to calculate the booking price.";
  }

  const handleConfirm = async (e: React.FormEvent) => {
    e.preventDefault();
    setBookingError("");
    if (!contactPhone.trim() && !contactEmail.trim()) {
      setBookingError("Enter a phone number or email address so the muse can contact you.");
      return;
    }
    setBusy(true);
    try {
      const user = await getSession();
      if (!user || user.role !== "client" || user.status !== "active") {
        router.push("/auth");
        return;
      }
      const bookingSlot = bookingType === "overnight" ? overnightTime : selectedSlot;
      const slotTime = /(?:^|\s)([01]\d|2[0-3]):([0-5]\d)$/.exec(bookingSlot);
      const meetingLocalTime = slotTime
        ? new Date(`${meetingDate}T${slotTime[1]}:${slotTime[2]}:00`)
        : null;
      const response = await fetch("/api/bookings", {
        method: "POST",
        headers: {
        Authorization: `Bearer ${user.idToken}`,
        "Content-Type": "application/json",
        },
        body: JSON.stringify({
        museId: model.id,
        bookingType,
        meetingDate,
        meetingTimezoneOffsetMinutes: meetingLocalTime && !Number.isNaN(meetingLocalTime.getTime())
          ? meetingLocalTime.getTimezoneOffset()
          : undefined,
        slot: bookingSlot,
        format: activeFormat.id,
        durationMinutes: activeDuration.minutes,
        moodNotes,
        alias,
        contactPhone,
        contactEmail,
        hotelAddress,
        paymentMethod,
        }),
      });
      const result = await response.json() as BookingCreationResponse;
      if (!response.ok || !result.bookingId) {
        throw new Error(result.error ?? "Unable to create the booking request.");
      }
      const booking: CreatedBooking = {
        id: result.bookingId,
        estimatedTotal: result.estimatedTotal ?? 0,
        bitcoinAmount: result.bitcoinAmount,
        bitcoinAddress: result.bitcoinAddress,
        bitcoinQrUrl: result.bitcoinQrUrl,
        bitcoinUsdRate: result.bitcoinUsdRate,
        bitcoinQuotedAt: result.bitcoinQuotedAt,
      };
      setCreatedBooking(booking);
      if (paymentMethod === "ccbill") {
        await startCcbillCheckout(booking.id, user.idToken);
      }
    } catch (error) {
      setBookingError(error instanceof Error ? error.message : "Unable to submit your booking request.");
    } finally {
      setBusy(false);
    }
  };

  async function startCcbillCheckout(bookingId: string, idToken: string) {
    const response = await fetch("/api/payments/ccbill/checkout", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${idToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ bookingId }),
    });
    const result = await response.json() as { checkoutUrl?: string; error?: string };
    if (!response.ok || !result.checkoutUrl) {
      throw new Error(result.error ?? "Unable to start CCBill checkout.");
    }
    window.location.assign(result.checkoutUrl);
  }

  async function submitBitcoinTransaction() {
    if (!createdBooking) return;
    setBusy(true);
    setBookingError("");
    try {
      const user = await getSession();
      if (!user || user.role !== "client" || user.status !== "active") {
        router.push("/auth");
        return;
      }
      const response = await fetch("/api/bookings/bitcoin-txid", {
        method: "POST",
        headers: {
        Authorization: `Bearer ${user.idToken}`,
        "Content-Type": "application/json",
        },
        body: JSON.stringify({
        bookingId: createdBooking.id,
        transactionId: bitcoinTxId,
        }),
      });
      const result = await response.json() as { error?: string };
      if (!response.ok) throw new Error(result.error ?? "Unable to submit the transaction ID.");
      setBitcoinSubmitted(true);
    } catch (error) {
      setBookingError(error instanceof Error ? error.message : "Unable to submit the transaction ID.");
    } finally {
      setBusy(false);
    }
  }

  async function copyBitcoinAddress(address: string) {
    try {
      if (!navigator.clipboard?.writeText) throw new Error("Clipboard access is unavailable.");
      await navigator.clipboard.writeText(address);
      setBitcoinCopyFeedback({ address, success: true });
    } catch {
      setBitcoinCopyFeedback({ address, success: false });
    }
  }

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
            {createdBooking ? (
              <div className="flex h-full flex-col justify-center py-6 text-center">
                <span className="mx-auto inline-flex items-center gap-2 rounded-full border border-champagne/40 bg-champagne/10 px-4 py-1 text-[11px] uppercase tracking-[0.22em] text-champagne">
                  {paymentMethod === "bitcoin"
                    ? bitcoinSubmitted ? "Payment Submitted for Review" : "Bitcoin Payment Instructions"
                    : "Booking Payment"}
                </span>
                <h4 className="mt-5 font-serif text-3xl italic text-blush">
                  {paymentMethod === "bitcoin"
                    ? bitcoinSubmitted ? "Your transaction is being reviewed." : `Complete payment for ${model.name}.`
                    : `Continue securely with CCBill.`}
                </h4>
                <p className="mt-3 text-sm text-muted-rose max-w-md mx-auto">
                  Meeting requested for <span className="text-blush font-medium">{meetingDate}</span> at{" "}
                  <span className="text-blush font-medium">{bookingType === "overnight" ? overnightTime : selectedSlot}</span>.
                </p>
                <p className="mx-auto mt-2 max-w-md text-xs text-muted-rose">
                  Meeting location: {hotelAddress}. Contact: {contactPhone || "—"}{contactEmail ? ` · ${contactEmail}` : ""}.
                </p>

                <div className="mt-6 rounded-2xl border silk-border bg-obsidian/70 p-5 text-left space-y-2.5 max-w-md mx-auto w-full">
                  <div className="flex justify-between text-xs">
                    <span className="text-muted-rose">Request reference</span>
                    <span className="font-mono text-champagne font-semibold">
                      RD-{model.monogram}-{createdBooking.id.slice(0, 4).toUpperCase()}
                    </span>
                  </div>
                  <div className="flex justify-between text-xs">
                    <span className="text-muted-rose">Booking type</span>
                    <span className="text-blush">{bookingType === "overnight" ? "Overnight" : "Private session"}</span>
                  </div>
                  {bookingType === "session" && <div className="flex justify-between text-xs">
                    <span className="text-muted-rose">Experience</span>
                    <span className="text-blush">{activeFormat.label} · {activeDuration.label}</span>
                  </div>}
                  <div className="flex justify-between text-xs pt-2 border-t silk-border">
                    <span className="text-muted-rose">Total due</span>
                    <span className="text-champagne font-semibold">
                      ${createdBooking.estimatedTotal} USD
                    </span>
                  </div>
                </div>

                {bookingError && <p role="alert" className="mx-auto mt-4 max-w-md rounded-xl border border-scarlet/40 bg-crimson/20 p-3 text-xs text-blush">{bookingError}</p>}

                {paymentMethod === "bitcoin" && !bitcoinSubmitted && <div className="mx-auto mt-5 w-full max-w-md rounded-2xl border silk-border bg-obsidian/60 p-4 text-left">
                  {createdBooking.bitcoinQrUrl && <Image
                    src={createdBooking.bitcoinQrUrl}
                    alt="Bitcoin payment QR code"
                    width={220}
                    height={220}
                    unoptimized
                    className="mx-auto mb-4 rounded-lg"
                  />}
                  <p className="text-[11px] uppercase tracking-wider text-muted-rose">Send exactly</p>
                  <p className="mt-1 font-mono text-2xl text-champagne">{createdBooking.bitcoinAmount} BTC</p>
                  <p className="mt-1 text-xs text-muted-rose">Live quote: ${createdBooking.bitcoinUsdRate?.toLocaleString()} USD/BTC · quoted {createdBooking.bitcoinQuotedAt ? new Date(createdBooking.bitcoinQuotedAt).toLocaleString() : "—"}</p>
                  <p className="mt-3 break-all rounded-lg bg-black/30 p-3 font-mono text-xs text-blush">{createdBooking.bitcoinAddress}</p>
                  {createdBooking.bitcoinAddress && <div className="mt-2 flex flex-wrap items-center gap-3">
                    <button
                      type="button"
                      onClick={() => {
                        const address = createdBooking.bitcoinAddress;
                        if (address) void copyBitcoinAddress(address);
                      }}
                      className="rounded-full border border-champagne/40 px-4 py-2 text-sm font-semibold text-champagne hover:bg-champagne/10"
                    >
                      {bitcoinCopyFeedback?.address === createdBooking.bitcoinAddress && bitcoinCopyFeedback.success ? "Copied" : "Copy address"}
                    </button>
                    {bitcoinCopyFeedback?.address === createdBooking.bitcoinAddress && (
                      <span role="status" aria-live="polite" className={`text-sm ${bitcoinCopyFeedback.success ? "text-champagne" : "text-scarlet"}`}>
                        {bitcoinCopyFeedback.success ? "Bitcoin address copied." : "Copy failed. Select the address to copy it manually."}
                      </span>
                    )}
                  </div>}
                  {createdBooking.bitcoinAddress && createdBooking.bitcoinAmount && <a
                    href={`bitcoin:${createdBooking.bitcoinAddress}?amount=${createdBooking.bitcoinAmount}`}
                    className="mt-3 inline-block text-xs text-champagne underline"
                  >Open in a Bitcoin wallet</a>}
                  <form onSubmit={(event) => { event.preventDefault(); void submitBitcoinTransaction(); }} className="mt-4 space-y-3">
                    <label className="block text-xs text-muted-rose" htmlFor="bitcoin-txid">Transaction ID</label>
                    <input
                      id="bitcoin-txid"
                      required
                      minLength={20}
                      maxLength={200}
                      value={bitcoinTxId}
                      onChange={(event) => setBitcoinTxId(event.target.value)}
                      className="w-full rounded-xl border silk-border bg-obsidian/75 px-3 py-2.5 text-xs text-blush focus:border-champagne/50 focus:outline-none"
                      placeholder="Paste your Bitcoin transaction ID"
                    />
                    <button disabled={busy || bitcoinTxId.trim().length < 20} className="w-full rounded-full border border-champagne/40 px-5 py-2.5 text-xs uppercase tracking-wider text-champagne disabled:opacity-50">
                      {busy ? "Submitting..." : "Submit transaction ID"}
                    </button>
                  </form>
                </div>}

                {paymentMethod === "bitcoin" && bitcoinSubmitted && <p className="mt-4 text-xs text-muted-rose">The administrator will verify the transaction before confirming your booking.</p>}

                {paymentMethod === "ccbill" && <div className="mx-auto mt-5 max-w-md">
                  <p className="text-xs text-muted-rose">You will be redirected to CCBill’s secure checkout. Your booking is confirmed after the payment notification is verified.</p>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={async () => {
                      setBusy(true);
                      setBookingError("");
                      try {
                        const user = await getSession();
                        if (!user) throw new Error("Sign in again to continue to checkout.");
                        await startCcbillCheckout(createdBooking.id, user.idToken);
                      } catch (error) {
                        setBookingError(error instanceof Error ? error.message : "Unable to start CCBill checkout.");
                      } finally {
                        setBusy(false);
                      }
                    }}
                    className="mt-4 rounded-full bg-linear-to-r from-crimson to-scarlet px-7 py-2.5 text-xs font-semibold uppercase tracking-widest text-white disabled:opacity-50"
                  >{busy ? "Connecting..." : "Continue to CCBill"}</button>
                </div>}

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
                    Booking Concierge
                  </span>
                  <h4 className="mt-1 font-serif text-2xl text-blush">
                    Tailor Your Encounter
                  </h4>
                </div>

                <div>
                  <label className="block text-xs uppercase tracking-wider text-muted-rose mb-2">Booking type</label>
                  <div className="grid grid-cols-2 gap-2">
                    <button type="button" onClick={() => setBookingType("session")} className={`rounded-xl border px-4 py-3 text-left text-sm transition-all ${bookingType === "session" ? "border-scarlet bg-crimson/20 text-blush" : "silk-border bg-obsidian/50 text-muted-rose"}`}>
                      Private session
                    </button>
                    <button type="button" disabled={!model.overnightPrice || model.overnightPrice < 1} onClick={() => setBookingType("overnight")} className={`rounded-xl border px-4 py-3 text-left text-sm transition-all disabled:cursor-not-allowed disabled:opacity-40 ${bookingType === "overnight" ? "border-scarlet bg-crimson/20 text-blush" : "silk-border bg-obsidian/50 text-muted-rose"}`}>
                      One  Night Stand· {model.overnightPrice ? `$${model.overnightPrice} USD` : "Unavailable"}
                    </button>
                  </div>
                </div>

                <div>
                  <label htmlFor="meeting-date" className="block text-xs uppercase tracking-wider text-muted-rose mb-2">Desired meeting date</label>
                  <input
                    id="meeting-date"
                    type="date"
                    required
                    min={(() => {
                      const today = new Date();
                      return `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}-${String(today.getDate()).padStart(2, "0")}`;
                    })()}
                    value={meetingDate}
                    onChange={(event) => setMeetingDate(event.target.value)}
                    className="w-full rounded-xl border silk-border bg-obsidian/70 px-3.5 py-2.5 text-sm text-blush focus:border-champagne/60 focus:outline-none"
                  />
                </div>

                {/* Experience Format */}
                {bookingType === "session" && <div>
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
                </div>}

                {/* Duration & Time Slot */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  {bookingType === "session" && <div>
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
                  </div>}

                  {bookingType === "overnight" ? (
                    <div className="sm:col-span-2">
                      <label htmlFor="overnight-time" className="block text-xs uppercase tracking-wider text-muted-rose mb-2">
                        Overnight start time ({model.timezone})
                      </label>
                      <input
                        id="overnight-time"
                        type="time"
                        required
                        value={overnightTime}
                        onChange={(event) => setOvernightTime(event.target.value)}
                        className="w-full rounded-xl border silk-border bg-obsidian/70 px-3.5 py-2.5 text-sm text-blush focus:border-champagne/60 focus:outline-none"
                      />
                    </div>
                  ) : <div>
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
                  </div>}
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

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label htmlFor="client-phone" className="block text-xs uppercase tracking-wider text-muted-rose mb-1.5">
                      Phone number <span className="normal-case tracking-normal">(or provide email)</span>
                    </label>
                    <input
                      id="client-phone"
                      type="tel"
                      autoComplete="tel"
                      value={contactPhone}
                      onChange={(event) => setContactPhone(event.target.value)}
                      placeholder="+1 555 123 4567"
                      className="w-full rounded-xl border silk-border bg-obsidian/70 px-3.5 py-2 text-sm text-blush placeholder:text-muted-rose/50 focus:border-champagne/60 focus:outline-none"
                    />
                  </div>
                  <div>
                    <label htmlFor="client-email" className="block text-xs uppercase tracking-wider text-muted-rose mb-1.5">
                      Email address <span className="normal-case tracking-normal">(or provide phone)</span>
                    </label>
                    <input
                      id="client-email"
                      type="email"
                      autoComplete="email"
                      value={contactEmail}
                      onChange={(event) => setContactEmail(event.target.value)}
                      placeholder="you@example.com"
                      className="w-full rounded-xl border silk-border bg-obsidian/70 px-3.5 py-2 text-sm text-blush placeholder:text-muted-rose/50 focus:border-champagne/60 focus:outline-none"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label htmlFor="hotel-address" className="block text-xs uppercase tracking-wider text-muted-rose mb-1.5">
                      Hotel / meeting address
                    </label>
                    <textarea
                      id="hotel-address"
                      required
                      maxLength={500}
                      rows={2}
                      value={hotelAddress}
                      onChange={(event) => setHotelAddress(event.target.value)}
                      placeholder="Hotel name and full address"
                      className="w-full rounded-xl border silk-border bg-obsidian/70 px-3.5 py-2 text-sm text-blush placeholder:text-muted-rose/50 focus:border-champagne/60 focus:outline-none"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs uppercase tracking-wider text-muted-rose mb-2">Payment method</label>
                  <div className="grid gap-2 sm:grid-cols-2">
                    {([
                      ["ccbill", "Credit / debit card", "Secure hosted checkout"],
                      ["bitcoin", "Bitcoin", "Live BTC/USD quote · admin verified"],
                    ] as const).map(([method, label, detail]) => <button
                      key={method}
                      type="button"
                      disabled={method === "ccbill" && cardPaymentAvailable !== true}
                      onClick={() => setPaymentMethod(method)}
                      className={`rounded-xl border px-4 py-3 text-left transition-all disabled:cursor-not-allowed disabled:opacity-50 ${paymentMethod === method ? "border-champagne bg-champagne/10" : "silk-border bg-obsidian/50"}`}
                    >
                      <span className="block text-sm text-blush">{label}</span>
                      <span className="mt-1 block text-[11px] text-muted-rose">
                        {method === "ccbill"
                          ? cardPaymentAvailable === null
                            ? "Checking card availability..."
                            : cardPaymentAvailable
                              ? detail
                              : "Card checkout is not configured"
                          : detail}
                      </span>
                    </button>)}
                  </div>
                  {cardPaymentAvailable === false && (
                    <p role="status" className="mt-2 text-xs text-champagne">
                      {paymentOptionsError || "Card payment is not set up. Please use the Bitcoin method instead."}
                    </p>
                  )}
                  {paymentMethod === "bitcoin" && (
                    <div className="mt-3 rounded-2xl border silk-border bg-obsidian/60 p-4 text-left">
                      <p className="text-xs leading-relaxed text-muted-rose">
                        Use your own Bitcoin wallet to send payment. The exact amount is converted from the booking price using a live BTC/USD quote.
                      </p>
                      {bitcoinQuoteKey === bitcoinQuoteRequestKey && bitcoinQuote ? (
                        <div className="mt-4 space-y-3">
                          {bitcoinQuote.bitcoinQrUrl && <Image
                            src={bitcoinQuote.bitcoinQrUrl}
                            alt="Bitcoin payment QR code"
                            width={220}
                            height={220}
                            unoptimized
                            className="mx-auto rounded-lg"
                          />}
                          {!bitcoinQuote.bitcoinQrUrl && (
                            <p className="text-xs text-muted-rose">
                              A QR code has not been added yet. Copy the wallet address below to pay.
                            </p>
                          )}
                          <div>
                            <p className="text-[11px] uppercase tracking-wider text-muted-rose">Amount due</p>
                            <p className="font-serif text-xl text-champagne">${bitcoinQuote.estimatedTotal} USD</p>
                            <p className="font-mono text-lg text-blush">{bitcoinQuote.bitcoinAmount} BTC</p>
                            <p className="text-[11px] text-muted-rose">
                              Quote: ${bitcoinQuote.bitcoinUsdRate?.toLocaleString()} USD/BTC · {bitcoinQuote.bitcoinQuotedAt ? new Date(bitcoinQuote.bitcoinQuotedAt).toLocaleString() : ""}
                            </p>
                          </div>
                          <p className="break-all rounded-lg bg-black/30 p-3 font-mono text-xs text-blush">{bitcoinQuote.bitcoinAddress}</p>
                          {bitcoinQuote.bitcoinAddress && <div className="flex flex-wrap items-center gap-3">
                            <button
                              type="button"
                              onClick={() => {
                                const address = bitcoinQuote.bitcoinAddress;
                                if (address) void copyBitcoinAddress(address);
                              }}
                              className="rounded-full border border-champagne/40 px-4 py-2 text-sm font-semibold text-champagne hover:bg-champagne/10"
                            >
                              {bitcoinCopyFeedback?.address === bitcoinQuote.bitcoinAddress && bitcoinCopyFeedback.success ? "Copied" : "Copy address"}
                            </button>
                            {bitcoinCopyFeedback?.address === bitcoinQuote.bitcoinAddress && (
                              <span role="status" aria-live="polite" className={`text-sm ${bitcoinCopyFeedback.success ? "text-champagne" : "text-scarlet"}`}>
                                {bitcoinCopyFeedback.success ? "Bitcoin address copied." : "Copy failed. Select the address to copy it manually."}
                              </span>
                            )}
                          </div>}
                          <p className="text-[11px] leading-relaxed text-muted-rose">
                            Preview only. Create the booking request before sending; the final payment instructions and quote will be shown next.
                          </p>
                          {bitcoinQuote.bitcoinAddress && bitcoinQuote.bitcoinAmount && <a
                            href={`bitcoin:${bitcoinQuote.bitcoinAddress}?amount=${bitcoinQuote.bitcoinAmount}`}
                            className="inline-block text-xs text-champagne underline"
                          >Open in a Bitcoin wallet</a>}
                        </div>
                      ) : bitcoinQuoteErrorKey === bitcoinQuoteRequestKey ? (
                        <p role="alert" className="mt-3 text-xs text-blush">{bitcoinQuoteError}</p>
                      ) : (
                        <p role="status" className="mt-3 text-xs text-muted-rose">Loading Bitcoin address, QR code, and live quote...</p>
                      )}
                    </div>
                  )}
                </div>

                {/* Checkout Summary */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pt-3 border-t silk-border">
                  <div>
                    <div className="text-[11px] uppercase tracking-wider text-muted-rose">
                      {bookingType === "overnight" ? "Overnight total" : "Session total"}
                    </div>
                    {pricingError && <p role="alert" className="mt-1 max-w-xs text-xs text-scarlet">{pricingError}</p>}
                    {!meetingDate && <p className="mt-1 text-xs text-muted-rose">Choose a meeting date to enable checkout.</p>}
                    <div className="flex items-baseline gap-2">
                      <span className="font-serif text-3xl text-champagne">
                        {estimatedTotal === null ? "—" : `$${estimatedTotal}`}
                      </span>
                      <span className="text-xs text-muted-rose">
                        USD · paid at request
                      </span>
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={busy || estimatedTotal === null || !meetingDate || (paymentMethod === "ccbill" && cardPaymentAvailable !== true)}
                    className="rounded-full bg-linear-to-r from-crimson via-scarlet to-rose-700 px-7 py-3 text-xs font-semibold uppercase tracking-[0.18em] text-white shadow-[0_0_26px_rgba(225,29,72,0.5)] hover:shadow-[0_0_36px_rgba(225,29,72,0.75)] transition-all cursor-pointer disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    {busy ? "Creating request..." : paymentMethod === "bitcoin" ? "Create Bitcoin Payment" : "Continue to Payment"}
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
