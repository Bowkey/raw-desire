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
    return Math.round(muse.overnightPrice * 100) / 100;
  }

  const duration = DURATIONS.find((item) => item.minutes === input.durationMinutes);
  const format = SESSION_FORMATS.find((item) => item.id === input.format);
  if (!duration || !format) throw new Error("Choose a valid session duration and format.");
  if (!Number.isFinite(muse.bookingPrice) || !muse.bookingPrice || muse.bookingPrice < 1) {
    throw new Error("This muse has not set a private-session price.");
  }
  return Math.max(
    120,
    Math.round(muse.bookingPrice * duration.multiplier) + format.surcharge,
  );
}
