import { NextResponse } from "next/server";
import { PaymentAuthError, requireActiveClient } from "@/lib/payment-auth";
import { getFirestoreRecord, patchFirestoreRecord } from "@/lib/firestore-rest-server";

export async function POST(request: Request) {
  try {
    const idToken = request.headers.get("authorization")?.replace(/^Bearer\s+/i, "") ?? null;
    const client = await requireActiveClient(idToken);
    const body = await request.json() as { bookingId?: string; transactionId?: string };
    const bookingId = body.bookingId?.trim();
    const transactionId = body.transactionId?.trim();
    if (!bookingId || !/^[a-f0-9-]{36}$/i.test(bookingId)) {
      return NextResponse.json({ error: "A valid booking reference is required." }, { status: 400 });
    }
    if (!transactionId || transactionId.length < 20 || transactionId.length > 200) {
      return NextResponse.json({ error: "Enter a valid Bitcoin transaction ID." }, { status: 400 });
    }

    const booking = await getFirestoreRecord("bookings", bookingId, client.idToken);
    if (!booking || booking.clientUid !== client.uid) {
      return NextResponse.json({ error: "The booking could not be found." }, { status: 404 });
    }
    if (booking.paymentMethod !== "bitcoin" || booking.paymentStatus !== "pending" || booking.status !== "payment_pending") {
      return NextResponse.json({ error: "This booking is not awaiting a Bitcoin transaction ID." }, { status: 409 });
    }

    await patchFirestoreRecord("bookings", bookingId, {
      bitcoinTxId: transactionId,
      paymentStatus: "verification_pending",
    }, client.idToken);
    return NextResponse.json({ success: true });
  } catch (error) {
    if (error instanceof PaymentAuthError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    console.error("Bitcoin transaction submission failed:", error);
    return NextResponse.json({ error: error instanceof Error ? error.message : "Unable to submit the transaction ID." }, { status: 500 });
  }
}
