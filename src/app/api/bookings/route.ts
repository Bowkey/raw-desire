import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { calculateBookingTotal, roundUpToNextHundred } from "@/lib/booking-pricing";
import { getBitcoinQuote } from "@/lib/bitcoin-price";
import { isGiftCardBrand } from "@/lib/gift-card";
import { getMeetingAt } from "@/lib/refund-policy";
import {
  createFirestoreRecord,
  getFirebaseServiceAccessToken,
  getFirestoreRecord,
} from "@/lib/firestore-rest-server";
import { PaymentAuthError, requireActiveClient } from "@/lib/payment-auth";

interface CreateBookingBody {
  museId?: string;
  bookingType?: "session" | "overnight";
  meetingDate?: string;
  meetingTimezoneOffsetMinutes?: number;
  slot?: string;
  format?: string;
  durationMinutes?: number;
  moodNotes?: string;
  alias?: string;
  contactPhone?: string;
  contactEmail?: string;
  hotelAddress?: string;
  paymentMethod?: "ccbill" | "bitcoin" | "giftcard";
  giftCardBrand?: string;
}

export async function POST(request: Request) {
  try {
    const idToken = request.headers.get("authorization")?.replace(/^Bearer\s+/i, "") ?? null;
    const client = await requireActiveClient(idToken);
    const body = await request.json() as CreateBookingBody;

    if (typeof body.museId !== "string" || !body.museId.trim()) {
      return NextResponse.json({ error: "Select a muse before continuing." }, { status: 400 });
    }
    if (!["session", "overnight"].includes(body.bookingType ?? "")) {
      return NextResponse.json({ error: "Choose a valid booking type." }, { status: 400 });
    }
    if (!["ccbill", "bitcoin", "giftcard"].includes(body.paymentMethod ?? "")) {
      return NextResponse.json({ error: "Choose a valid payment method." }, { status: 400 });
    }
    if (body.paymentMethod === "giftcard" && !isGiftCardBrand(body.giftCardBrand)) {
      return NextResponse.json({ error: "Choose a valid gift-card brand." }, { status: 400 });
    }

    const bookingType = body.bookingType as "session" | "overnight";
    const meetingDate = body.meetingDate;
    if (bookingType === "overnight" || meetingDate !== undefined) {
      if (typeof meetingDate !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(meetingDate)) {
        return NextResponse.json({ error: "Choose a valid meeting date." }, { status: 400 });
      }
      const parsedMeetingDate = new Date(`${meetingDate}T00:00:00.000Z`);
      if (
        Number.isNaN(parsedMeetingDate.getTime()) ||
        parsedMeetingDate.toISOString().slice(0, 10) !== meetingDate
      ) {
        return NextResponse.json({ error: "Choose a valid meeting date." }, { status: 400 });
      }
      if (meetingDate < new Date().toISOString().slice(0, 10)) {
        return NextResponse.json({ error: "Choose a meeting date that is today or later." }, { status: 400 });
      }
    }
    if (
      typeof body.meetingTimezoneOffsetMinutes === "number" &&
      (!Number.isInteger(body.meetingTimezoneOffsetMinutes) || Math.abs(body.meetingTimezoneOffsetMinutes) > 840)
    ) {
      return NextResponse.json({ error: "Choose a valid meeting time zone." }, { status: 400 });
    }

    const contactPhone = typeof body.contactPhone === "string" ? body.contactPhone.trim() : "";
    const contactEmail = typeof body.contactEmail === "string" ? body.contactEmail.trim() : "";
    const hotelAddress = typeof body.hotelAddress === "string" ? body.hotelAddress.trim() : "";
    if (!contactPhone && !contactEmail) {
      return NextResponse.json({ error: "Provide a phone number or email address." }, { status: 400 });
    }
    if (contactPhone) {
      const phoneDigits = contactPhone.replace(/\D/g, "").length;
      if (!/^[+()\d.\-\s]+$/.test(contactPhone) || phoneDigits < 7 || phoneDigits > 15) {
        return NextResponse.json({ error: "Enter a valid phone number." }, { status: 400 });
      }
    }
    if (contactEmail && (
      contactEmail.length > 254 ||
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(contactEmail)
    )) {
      return NextResponse.json({ error: "Enter a valid email address." }, { status: 400 });
    }
    if (!hotelAddress || hotelAddress.length > 500) {
      return NextResponse.json({ error: "Enter a hotel or meeting address up to 500 characters." }, { status: 400 });
    }

    const muse = await getFirestoreRecord("muses", body.museId, client.idToken);
    if (!muse || muse.published !== true || typeof muse.fullname !== "string") {
      return NextResponse.json({ error: "This muse is not available for booking." }, { status: 404 });
    }

    const paymentMethod = body.paymentMethod as "ccbill" | "bitcoin" | "giftcard";
    const format = bookingType === "overnight" ? "overnight" : body.format;
    const durationMinutes = bookingType === "overnight" ? 0 : body.durationMinutes;
    const slot = typeof body.slot === "string" ? body.slot.trim().slice(0, 80) : "";
    if (!slot) return NextResponse.json({ error: "Choose a meeting time." }, { status: 400 });
    if (bookingType === "overnight" && !/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(slot)) {
      return NextResponse.json({ error: "Choose a valid overnight start time." }, { status: 400 });
    }
    const meetingAt = meetingDate
      ? getMeetingAt(meetingDate, slot, body.meetingTimezoneOffsetMinutes ?? 0)
      : null;
    if (meetingAt && Date.parse(meetingAt) <= Date.now()) {
      return NextResponse.json({ error: "Choose a meeting time in the future." }, { status: 400 });
    }

    let estimatedTotal: number;
    try {
      estimatedTotal = calculateBookingTotal(
        {
          bookingPrice: typeof muse.bookingPrice === "number" ? muse.bookingPrice : undefined,
          overnightPrice: typeof muse.overnightPrice === "number" ? muse.overnightPrice : undefined,
        },
        {
          bookingType,
          durationMinutes: durationMinutes ?? 0,
          format: format ?? "",
        },
      );
    } catch (error) {
      return NextResponse.json({ error: error instanceof Error ? error.message : "Invalid booking price." }, { status: 400 });
    }

    const paymentAmountDue = paymentMethod === "giftcard"
      ? roundUpToNextHundred(estimatedTotal)
      : estimatedTotal;
    const bookingId = randomUUID();
    const now = new Date().toISOString();
    const booking: Record<string, unknown> = {
      clientUid: client.uid,
      museId: body.museId,
      museName: muse.fullname,
      slot,
      format,
      durationMinutes,
      moodNotes: typeof body.moodNotes === "string" ? body.moodNotes.trim().slice(0, 500) : "",
      alias: typeof body.alias === "string" ? body.alias.trim().slice(0, 80) : "",
      ...(contactPhone && { contactPhone }),
      ...(contactEmail && { contactEmail }),
      hotelAddress,
      estimatedTotal,
      paymentAmountDue,
      ...(paymentMethod === "giftcard" && { giftCardBrand: body.giftCardBrand }),
      bookingType,
      ...(meetingDate && { meetingDate }),
      ...(typeof body.meetingTimezoneOffsetMinutes === "number" && {
        meetingTimezoneOffsetMinutes: body.meetingTimezoneOffsetMinutes,
      }),
      ...(meetingAt && { meetingAt }),
      paymentMethod,
      paymentStatus: "pending",
      status: "payment_pending",
      createdAt: now,
    };

    if (paymentMethod === "bitcoin") {
      const settings = await getFirestoreRecord("settings", "platform", client.idToken);
      const bitcoinAddress = typeof settings?.bitcoinAddress === "string" ? settings.bitcoinAddress.trim() : "";
      const bitcoinQrUrl = typeof settings?.bitcoinQrUrl === "string" ? settings.bitcoinQrUrl : "";
      if (!bitcoinAddress) {
        return NextResponse.json({ error: "Bitcoin payments are not available yet. Contact the administrator." }, { status: 503 });
      }
      const quote = await getBitcoinQuote(estimatedTotal);
      Object.assign(booking, {
        bitcoinAddress,
        bitcoinQrUrl,
        bitcoinAmount: quote.amount,
        bitcoinUsdRate: quote.usdRate,
        bitcoinQuotedAt: quote.quotedAt,
      });
    }

    const accessToken = await getFirebaseServiceAccessToken();
    await createFirestoreRecord("bookings", bookingId, booking, accessToken);
    return NextResponse.json({
      bookingId,
      estimatedTotal,
      paymentAmountDue,
      bitcoinAmount: booking.bitcoinAmount,
      bitcoinAddress: booking.bitcoinAddress,
      bitcoinQrUrl: booking.bitcoinQrUrl,
      bitcoinUsdRate: booking.bitcoinUsdRate,
      bitcoinQuotedAt: booking.bitcoinQuotedAt,
    }, { status: 201 });
  } catch (error) {
    if (error instanceof PaymentAuthError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    console.error("Booking creation failed:", error);
    return NextResponse.json({
      error: error instanceof Error ? error.message : "Unable to create the booking request.",
    }, { status: 500 });
  }
}
