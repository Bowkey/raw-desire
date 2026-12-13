import { createHash } from "node:crypto";
import { NextResponse } from "next/server";
import { adminErrorResponse, requireAdmin } from "@/lib/admin-auth";

export async function POST(request: Request) {
  try {
    await requireAdmin(request.headers.get("authorization")?.replace(/^Bearer\s+/i, "") ?? null);
    const body = await request.json() as { purpose?: string };
    if (body.purpose !== "muse" && body.purpose !== "bitcoin-qr") {
      return NextResponse.json({ error: "Choose an allowed Cloudinary upload purpose." }, { status: 400 });
    }
    const cloudName = process.env.CLOUDINARY_CLOUD_NAME;
    const apiKey = process.env.CLOUDINARY_API_KEY;
    const apiSecret = process.env.CLOUDINARY_API_SECRET;
    if (!cloudName || !apiKey || !apiSecret) {
      return NextResponse.json({ error: "Cloudinary is not configured on the server." }, { status: 503 });
    }

    const timestamp = Math.floor(Date.now() / 1000);
    const folder = body.purpose === "bitcoin-qr" ? "raw-desire/payment-qr" : "raw-desire/muses";
    const signature = createHash("sha1")
      .update(`folder=${folder}&timestamp=${timestamp}${apiSecret}`)
      .digest("hex");

    return NextResponse.json({ cloudName, apiKey, timestamp, folder, signature });
  } catch (error) {
    if (error instanceof Error && "status" in error && typeof error.status === "number") {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    return adminErrorResponse(error);
  }
}
