import { NextResponse } from "next/server";
import {
  getFirebaseServiceAccessToken,
  getFirestoreRecord,
  patchFirestoreRecord,
} from "@/lib/firestore-rest-server";
import { canRequestRefund } from "@/lib/refund-policy";
import { PaymentAuthError, requireActiveClient } from "@/lib/payment-auth";

interface RouteContext {
  params: Promise<{ id: string }>;
}

export async function POST(request: Request, context: RouteContext) {
  try {
    const idToken = request.headers.get("authorization")?.replace(/^Bearer\s+/i, "") ?? null;
    const client = await requireActiveClient(idToken);
    const { id } = await context.params;
    if (!/^[a-f0-9-]{36}$/i.test(id)) {
      return NextResponse.json({ error: "A valid booking reference is required." }, { status: 400 });
    }

    const booking = await getFirestoreRecord("bookings", id, client.idToken);
    if (!booking || booking.clientUid !== client.uid) {
      return NextResponse.json({ error: "The booking could not be found." }, { status: 404 });
    }
    if (booking.refundStatus === "refunded" || booking.paymentStatus === "refunded") {
      return NextResponse.json({ error: "This booking has already been refunded." }, { status: 409 });
    }
    if (booking.refundStatus === "requested") {
      return NextResponse.json({ refundStatus: "requested" });
    }
    if (!canRequestRefund({
      meetingAt: typeof booking.meetingAt === "string" ? booking.meetingAt : undefined,
      meetingDate: typeof booking.meetingDate === "string" ? booking.meetingDate : "",
      bookingType: booking.bookingType === "session" ? "session" : "overnight",
    })) {
      return NextResponse.json({ error: "Refund requests must be submitted before the scheduled meeting begins." }, { status: 409 });
    }

    const requestedAt = new Date().toISOString();
    const serviceToken = await getFirebaseServiceAccessToken();
    await patchFirestoreRecord("bookings", id, {
      refundStatus: "requested",
      refundRequestedAt: requestedAt,
    }, serviceToken);
    return NextResponse.json({ refundStatus: "requested", refundRequestedAt: requestedAt });
  } catch (error) {
    if (error instanceof PaymentAuthError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    console.error("Refund request failed:", error);
    return NextResponse.json({
      error: error instanceof Error ? error.message : "Unable to submit the refund request.",
    }, { status: 500 });
  }
}
