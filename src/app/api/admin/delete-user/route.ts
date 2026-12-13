import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/admin-auth";
import { getFirebaseServiceAccessToken } from "@/lib/firestore-rest-server";

export async function POST(request: Request) {
  const apiKey = process.env.NEXT_PUBLIC_FIREBASE_API_KEY;
  const projectId = process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID;
  if (!apiKey || !projectId || !process.env.FIREBASE_SERVICE_ACCOUNT_JSON) {
    return NextResponse.json({ error: "Firebase admin deletion is not configured on the server." }, { status: 503 });
  }

  try {
    const idToken = request.headers.get("authorization")?.replace(/^Bearer\s+/i, "") ?? null;
    const { projectId: verifiedProjectId } = await requireAdmin(idToken);
    const body = await request.json() as { uid?: string };
    if (!body.uid || typeof body.uid !== "string") {
      return NextResponse.json({ error: "A client user ID is required." }, { status: 400 });
    }

    const accessToken = await getFirebaseServiceAccessToken(
      "https://www.googleapis.com/auth/identitytoolkit https://www.googleapis.com/auth/datastore",
    );
    const targetProfileUrl = `https://firestore.googleapis.com/v1/projects/${projectId}/databases/(default)/documents/users/${encodeURIComponent(body.uid)}`;
    const targetResponse = await fetch(targetProfileUrl, {
      headers: { Authorization: `Bearer ${accessToken}` },
    });
    const targetProfile = await targetResponse.json() as { fields?: { role?: { stringValue?: string } } };
    if (!targetResponse.ok || targetProfile.fields?.role?.stringValue !== "client") {
      return NextResponse.json({ error: "The requested account is not an existing client." }, { status: 404 });
    }

    const deleteAuthResponse = await fetch(
      `https://identitytoolkit.googleapis.com/v1/projects/${verifiedProjectId}/accounts:delete`,
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${accessToken}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ localId: body.uid }),
      },
    );
    if (!deleteAuthResponse.ok) {
      return NextResponse.json({ error: "Firebase Authentication could not delete the client account." }, { status: 502 });
    }

    const deleteProfileResponse = await fetch(targetProfileUrl, {
      method: "DELETE",
      headers: { Authorization: `Bearer ${accessToken}` },
    });
    if (!deleteProfileResponse.ok && deleteProfileResponse.status !== 404) {
      return NextResponse.json({ error: "The authentication account was deleted, but the Firestore profile cleanup failed." }, { status: 502 });
    }

    return NextResponse.json({ success: true });
  } catch (error) {
    if (error instanceof Error && "status" in error && typeof error.status === "number") {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    console.error("Firebase client account deletion failed:", error);
    return NextResponse.json({ error: "Unable to delete the client account." }, { status: 500 });
  }
}
