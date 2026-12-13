import { getFirestoreRecord } from "./firestore-rest-server";

export class PaymentAuthError extends Error {
  constructor(message: string, readonly status: number) {
    super(message);
  }
}

export async function requireActiveClient(idToken: string | null) {
  const apiKey = process.env.NEXT_PUBLIC_FIREBASE_API_KEY;
  if (!apiKey || !process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID) {
    throw new PaymentAuthError("Firebase is not configured on the server.", 503);
  }
  if (!idToken) throw new PaymentAuthError("Sign in as a client to continue.", 401);

  const response = await fetch(`https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${apiKey}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ idToken }),
    cache: "no-store",
  });
  const lookup = await response.json() as { users?: { localId?: string }[] };
  const uid = lookup.users?.[0]?.localId;
  if (!response.ok || !uid) {
    throw new PaymentAuthError("Your client session is invalid or expired.", 401);
  }

  const profile = await getFirestoreRecord("users", uid, idToken);
  if (profile?.role !== "client" || profile.status !== "active") {
    throw new PaymentAuthError("An active client account is required.", 403);
  }
  return { uid, idToken };
}
