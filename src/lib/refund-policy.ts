import type { BookingRecord } from "@/lib/firebase";

export function getMeetingAt(
  meetingDate: string,
  slot: string,
  timezoneOffsetMinutes: number,
) {
  const dateMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(meetingDate);
  const timeMatch = /(?:^|\s)([01]\d|2[0-3]):([0-5]\d)$/.exec(slot);
  if (!dateMatch || !timeMatch || !Number.isInteger(timezoneOffsetMinutes) || Math.abs(timezoneOffsetMinutes) > 840) {
    return null;
  }

  const [, yearValue, monthValue, dayValue] = dateMatch;
  const [, hourValue, minuteValue] = timeMatch;
  const year = Number(yearValue);
  const month = Number(monthValue);
  const day = Number(dayValue);
  const date = new Date(Date.UTC(year, month - 1, day));
  if (
    date.getUTCFullYear() !== year ||
    date.getUTCMonth() !== month - 1 ||
    date.getUTCDate() !== day
  ) {
    return null;
  }

  const localTimeAsUtc = Date.UTC(year, month - 1, day, Number(hourValue), Number(minuteValue));
  return new Date(localTimeAsUtc + timezoneOffsetMinutes * 60_000).toISOString();
}

export function canRequestRefund(
  booking: Pick<BookingRecord, "meetingAt" | "meetingDate" | "bookingType">,
  now = new Date(),
) {
  if (booking.meetingAt) {
    const meetingAt = new Date(booking.meetingAt);
    return !Number.isNaN(meetingAt.getTime()) && now.getTime() < meetingAt.getTime();
  }

  if (!booking.meetingDate) return booking.bookingType === "session";
  return /^\d{4}-\d{2}-\d{2}$/.test(booking.meetingDate) &&
    booking.meetingDate > now.toISOString().slice(0, 10);
}
