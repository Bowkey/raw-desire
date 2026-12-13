import { createSign } from "node:crypto";

interface ServiceAccount {
  client_email: string;
  private_key: string;
}

function encodeBase64Url(value: string) {
  return Buffer.from(value).toString("base64url");
}

export function encodeFirestoreValue(value: unknown): Record<string, unknown> {
  if (value === null) return { nullValue: null };
  if (typeof value === "boolean") return { booleanValue: value };
  if (typeof value === "number") {
    return Number.isInteger(value)
      ? { integerValue: String(value) }
      : { doubleValue: value };
  }
  if (typeof value === "string") return { stringValue: value };
  if (Array.isArray(value)) {
    return { arrayValue: { values: value.map(encodeFirestoreValue) } };
  }
  if (typeof value === "object") {
    return {
      mapValue: {
        fields: Object.fromEntries(
          Object.entries(value as Record<string, unknown>).map(([key, item]) => [
            key,
            encodeFirestoreValue(item),
          ]),
        ),
      },
    };
  }
  throw new Error("Unsupported Firestore field value.");
}

export function decodeFirestoreValue(value: Record<string, unknown>): unknown {
  if ("stringValue" in value) return value.stringValue;
  if ("integerValue" in value) return Number(value.integerValue);
  if ("doubleValue" in value) return value.doubleValue;
  if ("booleanValue" in value) return value.booleanValue;
  if ("timestampValue" in value) return value.timestampValue;
  if ("nullValue" in value) return null;
  if ("arrayValue" in value) {
    const array = value.arrayValue as { values?: Record<string, unknown>[] };
    return (array.values ?? []).map(decodeFirestoreValue);
  }
  if ("mapValue" in value) {
    const map = value.mapValue as { fields?: Record<string, Record<string, unknown>> };
    return decodeFirestoreFields(map.fields ?? {});
  }
  return undefined;
}

export function decodeFirestoreFields(fields: Record<string, Record<string, unknown>> = {}) {
  return Object.fromEntries(
    Object.entries(fields).map(([key, value]) => [key, decodeFirestoreValue(value)]),
  );
}

function firestoreDocumentUrl(collection: string, id: string) {
  const projectId = process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID;
  if (!projectId) throw new Error("Firebase is not configured on the server.");
  return `https://firestore.googleapis.com/v1/projects/${projectId}/databases/(default)/documents/${encodeURIComponent(collection)}/${encodeURIComponent(id)}`;
}

export async function getFirestoreRecord(
  collection: string,
  id: string,
  bearerToken: string,
): Promise<Record<string, unknown> | null> {
  const response = await fetch(firestoreDocumentUrl(collection, id), {
    headers: { Authorization: `Bearer ${bearerToken}` },
    cache: "no-store",
  });
  if (response.status === 404) return null;
  const data = await response.json() as {
    fields?: Record<string, Record<string, unknown>>;
    error?: { message?: string };
  };
  if (!response.ok) throw new Error(data.error?.message ?? "Firestore request failed.");
  return decodeFirestoreFields(data.fields);
}

export async function patchFirestoreRecord(
  collection: string,
  id: string,
  fields: Record<string, unknown>,
  bearerToken: string,
) {
  const url = new URL(firestoreDocumentUrl(collection, id));
  const encodedFields = Object.fromEntries(
    Object.entries(fields).map(([key, value]) => [key, encodeFirestoreValue(value)]),
  );
  Object.keys(fields).forEach((key) => url.searchParams.append("updateMask.fieldPaths", key));
  const response = await fetch(url, {
    method: "PATCH",
    headers: {
      Authorization: `Bearer ${bearerToken}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ fields: encodedFields }),
    cache: "no-store",
  });
  const data = await response.json() as { error?: { message?: string } };
  if (!response.ok) throw new Error(data.error?.message ?? "Unable to update the Firestore document.");
}

export async function createFirestoreRecord(
  collection: string,
  id: string,
  fields: Record<string, unknown>,
  bearerToken: string,
) {
  const projectId = process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID;
  if (!projectId) throw new Error("Firebase is not configured on the server.");
  const url = new URL(
    `https://firestore.googleapis.com/v1/projects/${projectId}/databases/(default)/documents/${encodeURIComponent(collection)}`,
  );
  url.searchParams.set("documentId", id);
  const encodedFields = Object.fromEntries(
    Object.entries(fields).map(([key, value]) => [key, encodeFirestoreValue(value)]),
  );
  const response = await fetch(url, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${bearerToken}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ fields: encodedFields }),
    cache: "no-store",
  });
  const data = await response.json() as { error?: { message?: string } };
  if (!response.ok) throw new Error(data.error?.message ?? "Unable to create the Firestore document.");
}

export async function getFirebaseServiceAccessToken(
  scope = "https://www.googleapis.com/auth/datastore",
) {
  const serviceAccountValue = process.env.FIREBASE_SERVICE_ACCOUNT_JSON;
  if (!serviceAccountValue) {
    throw new Error("FIREBASE_SERVICE_ACCOUNT_JSON is not configured on the server.");
  }

  let account: ServiceAccount;
  try {
    account = JSON.parse(serviceAccountValue) as ServiceAccount;
  } catch {
    throw new Error("FIREBASE_SERVICE_ACCOUNT_JSON is not valid JSON.");
  }
  if (!account.client_email || !account.private_key) {
    throw new Error("The Firebase service account is missing required fields.");
  }

  const issuedAt = Math.floor(Date.now() / 1000);
  const header = encodeBase64Url(JSON.stringify({ alg: "RS256", typ: "JWT" }));
  const claim = encodeBase64Url(JSON.stringify({
    iss: account.client_email,
    sub: account.client_email,
    aud: "https://oauth2.googleapis.com/token",
    iat: issuedAt,
    exp: issuedAt + 3600,
    scope,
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
    cache: "no-store",
  });
  const data = await response.json() as { access_token?: string; error_description?: string };
  if (!response.ok || !data.access_token) {
    throw new Error(data.error_description ?? "Unable to authorize the Firebase administrative request.");
  }
  return data.access_token;
}
