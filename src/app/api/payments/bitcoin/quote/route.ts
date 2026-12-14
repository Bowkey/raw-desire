import { NextResponse } from "next/server";
import { calculateBookingTotal } from "@/lib/booking-pricing";
import { getBitcoinQuote } from "@/lib/bitcoin-price";
import { getFirestoreRecord } from "@/lib/firestore-rest-server";
import { PaymentAuthError, requireActiveClient } from "@/lib/payment-auth";

interface BitcoinQuoteRequest {
  museId?: string;
  bookingType?: "session" | "overnight";
  format?: string;
  durationMinutes?: number;
}

export async function POST(request: Request) {
  try {
    const idToken = request.headers.get("authorization")?.replace(/^Bearer\s+/i, "") ?? null;
    const client = await requireActiveClient(idToken);
    const body = await request.json() as BitcoinQuoteRequest;

    if (
      typeof body.museId !== "string" ||
      !body.museId ||
      !["session", "overnight"].includes(body.bookingType ?? "")
    ) {
      return NextResponse.json({ error: "Choose a valid muse and booking type." }, { status: 400 });
    }

    const muse = await getFirestoreRecord("muses", body.museId, client.idToken);
    if (!muse || muse.published !== true || typeof muse.fullname !== "string") {
      return NextResponse.json({ error: "This muse is not available for booking." }, { status: 404 });
    }

    const bookingType = body.bookingType as "session" | "overnight";
    let estimatedTotal: number;
    try {
      estimatedTotal = calculateBookingTotal(
        {
          bookingPrice: typeof muse.bookingPrice === "number" ? muse.bookingPrice : undefined,
          overnightPrice: typeof muse.overnightPrice === "number" ? muse.overnightPrice : undefined,
        },
        {
          bookingType,
          durationMinutes: bookingType === "overnight" ? 0 : body.durationMinutes ?? 0,
          format: bookingType === "overnight" ? "overnight" : body.format ?? "",
        },
      );
    } catch (error) {
      return NextResponse.json({
        error: error instanceof Error ? error.message : "Invalid booking price.",
      }, { status: 400 });
    }

    const settings = await getFirestoreRecord("settings", "platform", client.idToken);
    const bitcoinAddress = typeof settings?.bitcoinAddress === "string" ? settings.bitcoinAddress.trim() : "";
    if (!bitcoinAddress) {
      return NextResponse.json({ error: "Bitcoin payments are not available yet. Contact the administrator." }, { status: 503 });
    }

    const quote = await getBitcoinQuote(estimatedTotal);
    return NextResponse.json({
      estimatedTotal,
      bitcoinAddress,
      bitcoinQrUrl: typeof settings?.bitcoinQrUrl === "string" ? settings.bitcoinQrUrl : "",
      bitcoinAmount: quote.amount,
      bitcoinUsdRate: quote.usdRate,
      bitcoinQuotedAt: quote.quotedAt,
    });
  } catch (error) {
    if (error instanceof PaymentAuthError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    console.error("Bitcoin quote creation failed:", error);
    return NextResponse.json({
      error: error instanceof Error ? error.message : "Unable to create a Bitcoin quote.",
    }, { status: 500 });
  }
}
