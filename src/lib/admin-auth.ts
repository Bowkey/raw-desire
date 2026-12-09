export class AdminAuthError extends Error {
  constructor(message: string, readonly status: number) {
    super(message);
  }
}

export async function requireAdmin(idToken: string | null) {
  const apiKey = process.env.NEXT_PUBLIC_FIREBASE_API_KEY;
  const projectId = process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID;
  if (!apiKey || !projectId) {
    throw new AdminAuthError("Firebase is not configured on the server.", 503);
  }
  if (!idToken) {
    throw new AdminAuthError("Sign in as an administrator to continue.", 401);
  }

  const lookupResponse = await fetch(`https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${apiKey}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ idToken }),
  });
  const lookup = await lookupResponse.json() as { users?: { localId?: string }[] };
  const uid = lookup.users?.[0]?.localId;
  if (!lookupResponse.ok || !uid) {
    throw new AdminAuthError("The administrator session is invalid or expired.", 401);
  }

  const profileResponse = await fetch(
    `https://firestore.googleapis.com/v1/projects/${projectId}/databases/(default)/documents/users/${encodeURIComponent(uid)}`,
    { headers: { Authorization: `Bearer ${idToken}` } },
  );
  const profile = await profileResponse.json() as {
    fields?: { role?: { stringValue?: string }; status?: { stringValue?: string } };
  };
  if (!profileResponse.ok || profile.fields?.role?.stringValue !== "admin" || profile.fields?.status?.stringValue !== "active") {
    throw new AdminAuthError("Administrator privileges are required.", 403);
  }
  return { uid, projectId, apiKey };
}

export function adminErrorResponse(error: unknown) {
  if (error instanceof AdminAuthError) {
    return Response.json({ error: error.message }, { status: error.status });
  }
  console.error("Firebase administrator verification failed:", error);
  return Response.json({ error: "Unable to verify administrator access." }, { status: 500 });
}
