import { createSign } from "node:crypto";
import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/admin-auth";

interface ServiceAccount {
  client_email: string;
  private_key: string;
}

function encodeBase64Url(value: string) {
  return Buffer.from(value).toString("base64url");
}

async function getServiceAccessToken(account: ServiceAccount) {
  const issuedAt = Math.floor(Date.now() / 1000);
  const header = encodeBase64Url(JSON.stringify({ alg: "RS256", typ: "JWT" }));
  const claim = encodeBase64Url(JSON.stringify({
    iss: account.client_email,
    sub: account.client_email,
    aud: "https://oauth2.googleapis.com/token",
    iat: issuedAt,
    exp: issuedAt + 3600,
    scope: "https://www.googleapis.com/auth/identitytoolkit https://www.googleapis.com/auth/datastore",
  }));
  const unsignedToken = `${header}.${claim}`;
  const signer = createSign("RSA-SHA256");
  signer.update(unsignedToken);
  const assertion = `${unsignedToken}.${signer.sign(account.private_key.replace(/\\n/g, "\n"), "base64url")}`;
  const response = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
      assertion,
    }),
  });
  const data = await response.json() as { access_token?: string; error_description?: string };
  if (!response.ok || !data.access_token) {
    throw new Error(data.error_description ?? "Unable to authorize the Firebase administrative request.");
  }
  return data.access_token;
}

export async function POST(request: Request) {
  const apiKey = process.env.NEXT_PUBLIC_FIREBASE_API_KEY;
  const projectId = process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID;
  const serviceAccountValue = process.env.FIREBASE_SERVICE_ACCOUNT_JSON;
  if (!apiKey || !projectId || !serviceAccountValue) {
    return NextResponse.json({ error: "Firebase admin deletion is not configured on the server." }, { status: 503 });
  }

  try {
    const idToken = request.headers.get("authorization")?.replace(/^Bearer\s+/i, "") ?? null;
    const { projectId: verifiedProjectId } = await requireAdmin(idToken);
    const body = await request.json() as { uid?: string };
    if (!body.uid || typeof body.uid !== "string") {
      return NextResponse.json({ error: "A client user ID is required." }, { status: 400 });
    }

    const serviceAccount = JSON.parse(serviceAccountValue) as ServiceAccount;
    if (!serviceAccount.client_email || !serviceAccount.private_key) {
      return NextResponse.json({ error: "The Firebase service account is missing required fields." }, { status: 500 });
    }
    const accessToken = await getServiceAccessToken(serviceAccount);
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
