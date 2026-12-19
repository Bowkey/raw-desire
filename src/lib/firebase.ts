"use client";

import { DEFAULT_HOURLY_RATE } from "@/data/models";

export type UserRole = "admin" | "muse" | "client";
export type AccountStatus = "active" | "suspended" | "deleted";

export interface AppUser {
  uid: string;
  email: string;
  idToken: string;
  refreshToken: string;
  expiresAt: number;
  username?: string;
  role: UserRole;
  status: AccountStatus;
  dob?: string;
  nationality?: string;
  gender?: string;
  sexualOrientation?: string;
  favorites?: string[];
  deletionRequested?: boolean;
}

export interface MuseRecord {
  id: string;
  fullname: string;
  age?: number | null;
  gender?: string;
  sexualPreference?: string;
  tagline?: string;
  caste?: string;
  nationality?: string;
  bookingPrice?: number | null;
  overnightPrice?: number | null;
  profileImage?: string | null;
  rating?: number | null;
  hourlyRate?: number | null;
  categories?: string[];
  tags?: string[];
  boundaries?: string[];
  theme?: string;
  media?: { url: string; type: "image" | "video" }[];
  published: boolean;
  createdAt?: string;
}

export interface BookingRecord {
  id: string;
  clientUid: string;
  museId: string;
  museName: string;
  slot: string;
  format: string;
  durationMinutes: number;
  estimatedTotal: number;
  bookingType: "session" | "overnight";
  meetingDate?: string;
  meetingTimezoneOffsetMinutes?: number;
  contactPhone?: string;
  contactEmail?: string;
  hotelAddress?: string;
  paymentMethod: "ccbill" | "bitcoin" | "giftcard";
  paymentStatus: string;
  paymentAmountDue?: number;
  giftCardBrand?: string;
  bitcoinTxId?: string;
  bitcoinAddress?: string;
  bitcoinQrUrl?: string;
  bitcoinAmount?: string;
  bitcoinUsdRate?: number;
  bitcoinQuotedAt?: string;
  meetingAt?: string;
  refundStatus?: "requested" | "refunded" | "declined";
  refundRequestedAt?: string;
  refundReviewedAt?: string;
  refundReviewedBy?: string;
  ccbillSubscriptionId?: string;
  ccbillTransactionId?: string;
  status: string;
  createdAt: string;
}

const apiKey = process.env.NEXT_PUBLIC_FIREBASE_API_KEY;
const projectId = process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID;
const authUrl = "https://identitytoolkit.googleapis.com/v1";
const firestoreUrl = `https://firestore.googleapis.com/v1/projects/${projectId}/databases/(default)/documents`;

export const isFirebaseConfigured = Boolean(apiKey && projectId);

function requireFirebaseConfig() {
  if (!apiKey || !projectId) {
    throw new Error("Firebase is not configured. Add the Firebase values to .env.local.");
  }
}

async function firebaseAuthRequest<T>(
  endpoint: string,
  body: Record<string, unknown>,
): Promise<T> {
  requireFirebaseConfig();
  const response = await fetch(`${authUrl}/${endpoint}?key=${apiKey}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const data = (await response.json()) as T & { error?: { message?: string } };
  if (!response.ok) {
    throw new Error(data.error?.message ?? "Firebase Authentication request failed.");
  }
  return data;
}

interface AuthResponse {
  localId: string;
  email: string;
  idToken: string;
  refreshToken: string;
  expiresIn: string;
}

export async function registerWithEmail(email: string, password: string) {
  return firebaseAuthRequest<AuthResponse>("accounts:signUp", {
    email,
    password,
    returnSecureToken: true,
  });
}

export async function signInWithEmail(email: string, password: string) {
  return firebaseAuthRequest<AuthResponse>("accounts:signInWithPassword", {
    email,
    password,
    returnSecureToken: true,
  });
}

export async function sendPasswordResetEmail(email: string) {
  await firebaseAuthRequest<{ email: string }>("accounts:sendOobCode", {
    requestType: "PASSWORD_RESET",
    email,
  });
}

async function refreshSession(user: AppUser): Promise<AppUser> {
  const response = await fetch(`https://securetoken.googleapis.com/v1/token?key=${apiKey}`, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "refresh_token",
      refresh_token: user.refreshToken,
    }),
  });
  const data = (await response.json()) as {
    id_token?: string;
    refresh_token?: string;
    expires_in?: string;
    error?: { message?: string };
  };
  if (!response.ok || !data.id_token || !data.refresh_token || !data.expires_in) {
    throw new Error(data.error?.message ?? "Your session expired. Please sign in again.");
  }
  return {
    ...user,
    idToken: data.id_token,
    refreshToken: data.refresh_token,
    expiresAt: Date.now() + Number(data.expires_in) * 1000,
  };
}

const SESSION_KEY = "raw-desire-session";

export function saveSession(user: AppUser) {
  if (typeof window !== "undefined") {
    window.localStorage.setItem(SESSION_KEY, JSON.stringify(user));
  }
}

export function clearSession() {
  if (typeof window !== "undefined") {
    window.localStorage.removeItem(SESSION_KEY);
  }
}

export async function getSession(): Promise<AppUser | null> {
  if (typeof window === "undefined") return null;
  const stored = window.localStorage.getItem(SESSION_KEY);
  if (!stored) return null;
  let user: AppUser;
  try {
    user = JSON.parse(stored) as AppUser;
  } catch {
    clearSession();
    return null;
  }
  if (user.expiresAt < Date.now() + 60_000) {
    user = await refreshSession(user);
    saveSession(user);
  }
  return user;
}

function encodeValue(value: unknown): Record<string, unknown> {
  if (value === null) return { nullValue: null };
  if (typeof value === "boolean") return { booleanValue: value };
  if (value instanceof Date) return { timestampValue: value.toISOString() };
  if (typeof value === "number") {
    return Number.isInteger(value)
      ? { integerValue: String(value) }
      : { doubleValue: value };
  }
  if (typeof value === "string") return { stringValue: value };
  if (Array.isArray(value)) return { arrayValue: { values: value.map(encodeValue) } };
  if (typeof value === "object") {
    return {
      mapValue: {
        fields: Object.fromEntries(
          Object.entries(value as Record<string, unknown>).map(([key, item]) => [
            key,
            encodeValue(item),
          ]),
        ),
      },
    };
  }
  throw new Error("Unsupported Firestore field value.");
}

function decodeValue(value: Record<string, unknown>): unknown {
  if ("stringValue" in value) return value.stringValue;
  if ("integerValue" in value) return Number(value.integerValue);
  if ("doubleValue" in value) return value.doubleValue;
  if ("booleanValue" in value) return value.booleanValue;
  if ("timestampValue" in value) return value.timestampValue;
  if ("nullValue" in value) return null;
  if ("arrayValue" in value) {
    const array = value.arrayValue as { values?: Record<string, unknown>[] };
    return (array.values ?? []).map(decodeValue);
  }
  if ("mapValue" in value) {
    const map = value.mapValue as { fields?: Record<string, Record<string, unknown>> };
    return decodeFields(map.fields ?? {});
  }
  return undefined;
}

function decodeFields(fields: Record<string, Record<string, unknown>> = {}) {
  return Object.fromEntries(
    Object.entries(fields).map(([key, value]) => [key, decodeValue(value)]),
  );
}

async function firestoreRequest<T>(
  path: string,
  user: AppUser | null,
  init: RequestInit = {},
): Promise<T> {
  requireFirebaseConfig();
  const response = await fetch(`${firestoreUrl}/${path}`, {
    ...init,
    headers: {
      "Content-Type": "application/json",
      ...(user ? { Authorization: `Bearer ${user.idToken}` } : {}),
      ...init.headers,
    },
  });
  const data = (await response.json().catch(() => ({}))) as T & {
    error?: { message?: string; status?: string };
  };
  if (!response.ok) {
    if (response.status === 404) throw new Error("Firestore document not found.");
    throw new Error(data.error?.message ?? "Firestore request failed.");
  }
  return data;
}

function documentFields<T>(document: { fields?: Record<string, Record<string, unknown>> }) {
  return decodeFields(document.fields) as T;
}

export async function getDocument<T>(
  collection: string,
  id: string,
  user: AppUser | null,
): Promise<T | null> {
  try {
    const doc = await firestoreRequest<{ fields?: Record<string, Record<string, unknown>> }>(
      `${collection}/${encodeURIComponent(id)}`,
      user,
    );
    return documentFields<T>(doc);
  } catch (error) {
    if (error instanceof Error && error.message === "Firestore document not found.") return null;
    throw error;
  }
}

export async function setDocument(
  collection: string,
  id: string,
  data: object,
  user: AppUser,
) {
  const fields = Object.fromEntries(
    Object.entries(data).map(([key, value]) => [key, encodeValue(value)]),
  );
  const mask = new URLSearchParams();
  Object.keys(data).forEach((key) => mask.append("updateMask.fieldPaths", key));
  await firestoreRequest(
    `${collection}/${encodeURIComponent(id)}?${mask.toString()}`,
    user,
    { method: "PATCH", body: JSON.stringify({ fields }) },
  );
}

export async function deleteDocument(collection: string, id: string, user: AppUser) {
  await firestoreRequest(
    `${collection}/${encodeURIComponent(id)}`,
    user,
    { method: "DELETE" },
  );
}

export async function listDocuments<T extends { id: string }>(
  collection: string,
  user: AppUser | null,
): Promise<T[]> {
  const response = await firestoreRequest<{
    documents?: { name: string; fields?: Record<string, Record<string, unknown>> }[];
  }>(`${collection}?pageSize=1000`, user);
  return (response.documents ?? []).map((document) => ({
    ...documentFields<Omit<T, "id">>(document),
    id: document.name.split("/").pop() ?? "",
  })) as T[];
}

export async function queryPublishedMuses(user: AppUser | null, limit = 6) {
  requireFirebaseConfig();
  const response = await firestoreRequest<
    { document?: { name: string; fields?: Record<string, Record<string, unknown>> } }[]
  >(":runQuery", user, {
    method: "POST",
    body: JSON.stringify({
      structuredQuery: {
        from: [{ collectionId: "muses" }],
        where: {
          fieldFilter: {
            field: { fieldPath: "published" },
            op: "EQUAL",
            value: { booleanValue: true },
          },
        },
        limit: Math.min(1000, Math.max(1, limit)),
      },
    }),
  });
  return response.flatMap(({ document }) =>
    document
      ? [{
          ...documentFields<Omit<MuseRecord, "id">>(document),
          id: document.name.split("/").pop() ?? "",
        }]
      : [],
  );
}

export async function queryClientBookings(user: AppUser) {
  requireFirebaseConfig();
  const response = await firestoreRequest<
    { document?: { name: string; fields?: Record<string, Record<string, unknown>> } }[]
  >(":runQuery", user, {
    method: "POST",
    body: JSON.stringify({
      structuredQuery: {
        from: [{ collectionId: "bookings" }],
        where: {
          fieldFilter: {
            field: { fieldPath: "clientUid" },
            op: "EQUAL",
            value: { stringValue: user.uid },
          },
        },
        limit: 100,
      },
    }),
  });
  return response.flatMap(({ document }) =>
    document
      ? [{
          ...documentFields<Omit<BookingRecord, "id">>(document),
          id: document.name.split("/").pop() ?? "",
        }]
      : [],
  );
}

export async function queryActiveAnnouncements(user: AppUser | null) {
  requireFirebaseConfig();
  const response = await firestoreRequest<
    { document?: { name: string; fields?: Record<string, Record<string, unknown>> } }[]
  >(":runQuery", user, {
    method: "POST",
    body: JSON.stringify({
      structuredQuery: {
        from: [{ collectionId: "announcements" }],
        where: {
          fieldFilter: {
            field: { fieldPath: "active" },
            op: "EQUAL",
            value: { booleanValue: true },
          },
        },
        limit: 3,
      },
    }),
  });
  return response.flatMap(({ document }) =>
    document
      ? [{
          ...documentFields<{ title: string; body: string; active: boolean }>(document),
          id: document.name.split("/").pop() ?? "",
        }]
      : [],
  );
}

export function accountFromAuth(
  response: AuthResponse,
  profile: Partial<AppUser> = {},
): AppUser {
  return {
    uid: response.localId,
    email: response.email,
    idToken: response.idToken,
    refreshToken: response.refreshToken,
    expiresAt: Date.now() + Number(response.expiresIn) * 1000,
    role: profile.role ?? "client",
    status: profile.status ?? "active",
    username: profile.username,
    dob: profile.dob,
    nationality: profile.nationality,
    gender: profile.gender,
    sexualOrientation: profile.sexualOrientation,
    favorites: profile.favorites ?? [],
    deletionRequested: profile.deletionRequested ?? false,
  };
}

export function mapMuseToModel(muse: MuseRecord) {
  const categories = muse.categories ?? [];
  const mediaImage = (typeof muse.profileImage === "string" && muse.profileImage) ||
    muse.media?.find((item) => item.type === "image")?.url;
  return {
    id: muse.id,
    name: muse.fullname,
    age: typeof muse.age === "number" ? muse.age : undefined,
    nationality: muse.nationality ?? undefined,
    monogram: muse.fullname.split(/\s+/).map((part) => part[0]).join("").slice(0, 2).toUpperCase(),
    tagline: muse.tagline ?? "",
    city: "Location not listed",
    timezone: "Local time",
    status: "By Invitation" as const,
    isLive: false,
    rating: typeof muse.rating === "number" ? muse.rating : 0,
    sessionsCompleted: 0,
    baseRate30Min: typeof muse.bookingPrice === "number" ? muse.bookingPrice : 0,
    hourlyRate: typeof muse.hourlyRate === "number" && muse.hourlyRate > 0
      ? muse.hourlyRate
      : DEFAULT_HOURLY_RATE,
    overnightPrice: typeof muse.overnightPrice === "number" ? muse.overnightPrice : undefined,
    categories: categories as ("Live Tonight" | "Intimate Video" | "Velvet & Roleplay" | "GFE & Companionship" | "Dominant & Fetish")[],
    tags: muse.tags ?? [],
    languages: [],
    bio: "",
    signatureMood: muse.theme ?? "",
    boundaries: (muse.boundaries ?? []).join(", "),
    theme: "crimson-silk" as const,
    slots: ["Request a time"],
    profileImage: mediaImage,
    caste: muse.caste ?? "",
    gender: muse.gender ?? "",
  };
}

export const MUSE_CATEGORIES = [
  "Live Tonight",
  "Intimate Video",
  "Velvet & Roleplay",
  "GFE & Companionship",
  "Dominant & Fetish",
];
export const MUSE_TAGS = [
  "Sensual",
  "Companionship",
  "Roleplay",
  "Fashion",
  "Wellness",
  "Conversation",
  "Travel",
];
export const MUSE_BOUNDARIES = [
  "Respectful communication",
  "No recording",
  "No off-platform contact",
  "Advance booking required",
  "Online sessions only",
  "Consent check required",
];
export const MUSE_THEMES = [
  "crimson-silk",
  "midnight-plum",
  "champagne-noir",
  "scarlet-velvet",
  "obsidian-ember",
  "rose-bordeaux",
];
