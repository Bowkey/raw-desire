import { createHash } from "node:crypto";
import { NextResponse } from "next/server";
import { calculateBookingTotal } from "@/lib/booking-pricing";
import { PaymentAuthError, requireActiveClient } from "@/lib/payment-auth";
import { getFirestoreRecord } from "@/lib/firestore-rest-server";

export async function POST(request: Request) {
  try {
    const idToken = request.headers.get("authorization")?.replace(/^Bearer\s+/i, "") ?? null;
    const client = await requireActiveClient(idToken);
    const body = await request.json() as { bookingId?: string };
    const bookingId = body.bookingId?.trim();
    if (!bookingId || !/^[a-f0-9-]{36}$/i.test(bookingId)) {
      return NextResponse.json({ error: "A valid booking reference is required." }, { status: 400 });
    }
    const booking = await getFirestoreRecord("bookings", bookingId, client.idToken);
    if (!booking || booking.clientUid !== client.uid) {
      return NextResponse.json({ error: "The booking could not be found." }, { status: 404 });
    }
    if (booking.paymentMethod !== "ccbill" || booking.paymentStatus !== "pending" || booking.status !== "payment_pending") {
      return NextResponse.json({ error: "This booking is not awaiting CCBill payment." }, { status: 409 });
    }

    const muse = await getFirestoreRecord("muses", String(booking.museId), client.idToken);
    if (!muse || muse.published !== true) {
      return NextResponse.json({ error: "This muse is no longer available for booking." }, { status: 409 });
    }
    const amount = calculateBookingTotal(
      {
        bookingPrice: typeof muse.bookingPrice === "number" ? muse.bookingPrice : undefined,
        overnightPrice: typeof muse.overnightPrice === "number" ? muse.overnightPrice : undefined,
      },
      {
        bookingType: booking.bookingType as "session" | "overnight",
        durationMinutes: Number(booking.durationMinutes),
        format: String(booking.format),
      },
    );
    if (amount !== booking.estimatedTotal) {
      return NextResponse.json({ error: "The booking price changed. Create a new request to continue." }, { status: 409 });
    }

    const flexId = process.env.CCBILL_FLEX_ID;
    const clientSubacc = process.env.CCBILL_CLIENT_SUBACC;
    const encryptionKey = process.env.CCBILL_ENCRYPTION_KEY;
    if (!flexId || !clientSubacc || !encryptionKey) {
      return NextResponse.json({ error: "CCBill checkout is not configured on the server." }, { status: 503 });
    }
    if (!/^[\w-]{1,100}$/.test(flexId) || !/^\d{1,10}$/.test(clientSubacc)) {
      return NextResponse.json({ error: "CCBill checkout configuration is invalid." }, { status: 503 });
    }

    const initialPrice = amount.toFixed(2);
    const initialPeriod = "0";
    const currencyCode = "840";
    const formDigest = createHash("md5")
      .update(`${initialPrice}${initialPeriod}${currencyCode}${encryptionKey}`)
      .digest("hex");
    const checkoutUrl = new URL(`https://api.ccbill.com/wap-frontflex/flexforms/${encodeURIComponent(flexId)}`);
    checkoutUrl.searchParams.set("clientSubacc", clientSubacc);
    checkoutUrl.searchParams.set("initialPrice", initialPrice);
    checkoutUrl.searchParams.set("initialPeriod", initialPeriod);
    checkoutUrl.searchParams.set("currencyCode", currencyCode);
    checkoutUrl.searchParams.set("formDigest", formDigest);
    checkoutUrl.searchParams.set("X-bookingId", bookingId);
    return NextResponse.json({ checkoutUrl: checkoutUrl.toString() });
  } catch (error) {
    if (error instanceof PaymentAuthError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    console.error("CCBill checkout creation failed:", error);
    return NextResponse.json({ error: error instanceof Error ? error.message : "Unable to start CCBill checkout." }, { status: 500 });
  }
}
