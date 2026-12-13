import { createHash, timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import {
  getFirebaseServiceAccessToken,
  getFirestoreRecord,
  patchFirestoreRecord,
} from "@/lib/firestore-rest-server";

function getField(fields: Record<string, string>, name: string) {
  const key = Object.keys(fields).find((candidate) => candidate.toLowerCase() === name.toLowerCase());
  return key ? fields[key] : undefined;
}

function digestMatches(actual: string, expected: string) {
  if (!/^[a-f0-9]{32}$/i.test(actual)) return false;
  const actualBytes = Buffer.from(actual, "hex");
  const expectedBytes = Buffer.from(expected, "hex");
  return actualBytes.length === expectedBytes.length && timingSafeEqual(actualBytes, expectedBytes);
}

function secretMatches(actual: string, expected: string) {
  const actualBytes = Buffer.from(actual);
  const expectedBytes = Buffer.from(expected);
  return actualBytes.length === expectedBytes.length && timingSafeEqual(actualBytes, expectedBytes);
}

async function readFields(request: Request) {
  const contentType = request.headers.get("content-type") ?? "";
  if (contentType.includes("application/json")) {
    const body = await request.json() as Record<string, unknown>;
    return Object.fromEntries(
      Object.entries(body).map(([key, value]) => [key, String(value)]),
    );
  }
  const body = new URLSearchParams(await request.text());
  return Object.fromEntries(body.entries());
}

export async function POST(request: Request) {
  try {
    const url = new URL(request.url);
    const eventType = url.searchParams.get("eventType") ?? url.searchParams.get("event");
    if (eventType !== "NewSaleSuccess") {
      return NextResponse.json({ received: true, ignored: true });
    }

    const accountNumber = process.env.CCBILL_CLIENT_ACCNUM;
    const expectedSubaccount = process.env.CCBILL_CLIENT_SUBACC;
    const encryptionKey = process.env.CCBILL_ENCRYPTION_KEY;
    const webhookSecret = process.env.CCBILL_WEBHOOK_SECRET;
    if (!accountNumber || !expectedSubaccount || !encryptionKey || !webhookSecret) {
      return NextResponse.json({ error: "CCBill webhook is not configured on the server." }, { status: 503 });
    }
    if (!secretMatches(url.searchParams.get("secret") ?? "", webhookSecret)) {
      return NextResponse.json({ error: "CCBill webhook authentication failed." }, { status: 401 });
    }
    if (
      url.searchParams.get("clientAccnum") !== accountNumber ||
      url.searchParams.get("clientSubacc") !== expectedSubaccount
    ) {
      return NextResponse.json({ error: "CCBill account verification failed." }, { status: 401 });
    }

    const fields = await readFields(request);
    const bookingId = getField(fields, "X-bookingId");
    const subscriptionId = getField(fields, "subscriptionId");
    const validationDigest = getField(fields, "dynamicPricingValidationDigest");
    const chargedAmount = Number(getField(fields, "subscriptionInitialPrice"));
    const chargedCurrency = getField(fields, "subscriptionCurrencyCode");
    const transactionId = getField(fields, "transactionId");
    if (!bookingId || !/^[a-f0-9-]{36}$/i.test(bookingId) || !subscriptionId || !validationDigest) {
      return NextResponse.json({ error: "CCBill payment notification is missing required fields." }, { status: 400 });
    }

    const expectedDigest = createHash("md5")
      .update(`${subscriptionId}1${encryptionKey}`)
      .digest("hex");
    if (!digestMatches(validationDigest, expectedDigest)) {
      return NextResponse.json({ error: "CCBill payment signature is invalid." }, { status: 401 });
    }

    const accessToken = await getFirebaseServiceAccessToken();
    const booking = await getFirestoreRecord("bookings", bookingId, accessToken);
    if (!booking || booking.paymentMethod !== "ccbill") {
      return NextResponse.json({ error: "The matching CCBill booking was not found." }, { status: 404 });
    }
    if (
      booking.paymentStatus === "paid" &&
      booking.ccbillSubscriptionId === subscriptionId
    ) {
      return NextResponse.json({ received: true, duplicate: true });
    }
    if (booking.paymentStatus !== "pending" || booking.status !== "payment_pending") {
      return NextResponse.json({ error: "The booking is not awaiting payment." }, { status: 409 });
    }
    if (
      !Number.isFinite(chargedAmount) ||
      Math.abs(chargedAmount - Number(booking.estimatedTotal)) > 0.001 ||
      chargedCurrency !== "840"
    ) {
      return NextResponse.json({ error: "The CCBill transaction amount or currency does not match the booking." }, { status: 409 });
    }

    await patchFirestoreRecord("bookings", bookingId, {
      paymentStatus: "paid",
      status: "requested",
      ccbillSubscriptionId: subscriptionId,
      ccbillTransactionId: transactionId ?? "",
      paidAt: new Date().toISOString(),
    }, accessToken);
    return NextResponse.json({ received: true });
  } catch (error) {
    console.error("CCBill payment webhook failed:", error);
    return NextResponse.json({
      error: error instanceof Error ? error.message : "Unable to process the CCBill payment notification.",
    }, { status: 500 });
  }
}
