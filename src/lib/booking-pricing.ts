import { DURATIONS, SESSION_FORMATS } from "@/data/models";

export interface BookingPriceInput {
  bookingType: "session" | "overnight";
  durationMinutes: number;
  format: string;
}

export interface BookingPriceMuse {
  bookingPrice?: number;
  overnightPrice?: number;
}

export function calculateBookingTotal(muse: BookingPriceMuse, input: BookingPriceInput) {
  if (input.bookingType === "overnight") {
    if (!Number.isFinite(muse.overnightPrice) || !muse.overnightPrice || muse.overnightPrice < 1) {
      throw new Error("This muse has not set an overnight booking price.");
    }
    return validateTotal(Math.round(muse.overnightPrice * 100) / 100);
  }

  const duration = DURATIONS.find((item) => item.minutes === input.durationMinutes);
  const format = SESSION_FORMATS.find((item) => item.id === input.format);
  if (!duration || !format) throw new Error("Choose a valid session duration and format.");
  if (!Number.isFinite(muse.bookingPrice) || !muse.bookingPrice || muse.bookingPrice < 1) {
    throw new Error("This muse has not set a private-session price.");
  }
  return validateTotal(Math.max(
    120,
    Math.round(muse.bookingPrice * duration.multiplier) + format.surcharge,
  ));
}

export function roundUpToNextHundred(amount: number) {
  if (!Number.isFinite(amount) || amount < 0) {
    throw new Error("A valid amount is required for gift-card payment.");
  }
  return Math.ceil(amount / 100) * 100;
}

function validateTotal(total: number) {
  if (!Number.isFinite(total) || total > 100_000) {
    throw new Error("The booking price must not exceed $100,000 USD.");
  }
  return total;
}
