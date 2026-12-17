import { NextResponse } from "next/server";
import {
  createFirestoreRecord,
  getFirebaseServiceAccessToken,
  getFirestoreRecord,
  patchFirestoreRecord,
} from "@/lib/firestore-rest-server";
import { PaymentAuthError, requireActiveClient } from "@/lib/payment-auth";

const MAX_IMAGE_SIZE_BYTES = 700 * 1024;
const allowedImageTypes = ["image/jpeg", "image/png", "image/webp"];

function hasImageSignature(bytes: Uint8Array, mimeType: string) {
  if (mimeType === "image/jpeg") {
    return bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
  }
  if (mimeType === "image/png") {
    return [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]
      .every((byte, index) => bytes[index] === byte);
  }
  return mimeType === "image/webp"
    && String.fromCharCode(...bytes.slice(0, 4)) === "RIFF"
    && String.fromCharCode(...bytes.slice(8, 12)) === "WEBP";
}

export async function POST(request: Request) {
  try {
    const idToken = request.headers.get("authorization")?.replace(/^Bearer\s+/i, "") ?? null;
    const client = await requireActiveClient(idToken);
    const form = await request.formData();
    const bookingId = String(form.get("bookingId") ?? "").trim();
    if (!/^[a-f0-9-]{36}$/i.test(bookingId)) {
      return NextResponse.json({ error: "A valid booking reference is required." }, { status: 400 });
    }

    const booking = await getFirestoreRecord("bookings", bookingId, client.idToken);
    if (!booking || booking.clientUid !== client.uid) {
      return NextResponse.json({ error: "The booking could not be found." }, { status: 404 });
    }
    if (booking.paymentMethod !== "giftcard") {
      return NextResponse.json({ error: "This booking is not using gift-card payment." }, { status: 409 });
    }

    const serviceToken = await getFirebaseServiceAccessToken();
    const existing = await getFirestoreRecord("giftCardSubmissions", bookingId, serviceToken);
    if (existing) {
      if (existing.clientUid !== client.uid) {
        return NextResponse.json({ error: "The gift-card submission could not be found." }, { status: 404 });
      }
      if (booking.paymentStatus === "pending" && booking.status === "payment_pending") {
        await patchFirestoreRecord("bookings", bookingId, {
          paymentStatus: "verification_pending",
        }, serviceToken);
      }
      return NextResponse.json({ success: true, alreadySubmitted: true });
    }

    if (booking.paymentStatus !== "pending" || booking.status !== "payment_pending") {
      return NextResponse.json({ error: "This booking is no longer awaiting a gift-card submission." }, { status: 409 });
    }

    const code = String(form.get("code") ?? "").trim();
    const uploadedFile = form.get("image");
    const file = uploadedFile instanceof File && uploadedFile.size > 0 ? uploadedFile : null;
    if ((code.length > 0) === Boolean(file)) {
      return NextResponse.json({ error: "Submit either a gift-card code or one card image." }, { status: 400 });
    }
    if (code && (code.length < 4 || code.length > 256 || /[\r\n]/.test(code))) {
      return NextResponse.json({ error: "Enter a valid gift-card code." }, { status: 400 });
    }

    const brand = String(booking.giftCardBrand ?? "");
    if (!["apple", "google-play", "amazon", "steam"].includes(brand)) {
      return NextResponse.json({ error: "The booking has an invalid gift-card brand." }, { status: 409 });
    }

    let imageDataUrl: string | undefined;
    if (file) {
      if (!allowedImageTypes.includes(file.type)) {
        return NextResponse.json({ error: "Upload a JPEG, PNG, or WebP card image." }, { status: 400 });
      }
      if (file.size > MAX_IMAGE_SIZE_BYTES) {
        return NextResponse.json({ error: "The card image must be 700 KB or smaller." }, { status: 413 });
      }
      const bytes = new Uint8Array(await file.arrayBuffer());
      if (!hasImageSignature(bytes, file.type)) {
        return NextResponse.json({ error: "The uploaded file is not a valid card image." }, { status: 400 });
      }
      imageDataUrl = `data:${file.type};base64,${Buffer.from(bytes).toString("base64")}`;
    }

    const submittedAt = new Date().toISOString();
    const submission = {
      bookingId,
      clientUid: client.uid,
      brand,
      submittedAt,
      ...(code && { code }),
      ...(imageDataUrl && { imageDataUrl }),
    };

    try {
      await createFirestoreRecord("giftCardSubmissions", bookingId, submission, serviceToken);
    } catch (error) {
      const savedSubmission = await getFirestoreRecord("giftCardSubmissions", bookingId, serviceToken);
      if (!savedSubmission || savedSubmission.clientUid !== client.uid) throw error;
    }
    await patchFirestoreRecord("bookings", bookingId, {
      paymentStatus: "verification_pending",
    }, serviceToken);

    return NextResponse.json({ success: true });
  } catch (error) {
    if (error instanceof PaymentAuthError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    console.error("Gift-card submission failed:", error);
    return NextResponse.json({
      error: error instanceof Error ? error.message : "Unable to submit the gift-card details.",
    }, { status: 500 });
  }
}
