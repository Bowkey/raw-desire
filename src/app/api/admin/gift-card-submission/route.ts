import { NextResponse } from "next/server";
import { getFirestoreRecord } from "@/lib/firestore-rest-server";
import { adminErrorResponse, requireAdmin } from "@/lib/admin-auth";

export async function POST(request: Request) {
  try {
    const idToken = request.headers.get("authorization")?.replace(/^Bearer\s+/i, "") ?? null;
    await requireAdmin(idToken);
    const body = await request.json() as { bookingId?: string };
    const bookingId = body.bookingId?.trim() ?? "";
    if (!/^[a-f0-9-]{36}$/i.test(bookingId)) {
      return NextResponse.json({ error: "A valid booking reference is required." }, { status: 400 });
    }

    const submission = await getFirestoreRecord("giftCardSubmissions", bookingId, idToken ?? "");
    if (!submission || submission.bookingId !== bookingId) {
      return NextResponse.json({ error: "No gift-card submission was found for this booking." }, { status: 404 });
    }
    return NextResponse.json({
      submission: {
        bookingId,
        brand: submission.brand,
        submittedAt: submission.submittedAt,
        ...(typeof submission.code === "string" && { code: submission.code }),
        ...(typeof submission.imageDataUrl === "string" && { imageDataUrl: submission.imageDataUrl }),
      },
    }, { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) {
    return adminErrorResponse(error);
  }
}
