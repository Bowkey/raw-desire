"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Image from "next/image";
import { DEFAULT_HOURLY_RATE, 
  DEFAULT_NATIONALITY,
  DEFAULT_SEXUAL_PREFERENCE, DEFAULT_CASTE
} from "@/data/models";
import { getGiftCardBrandLabel } from "@/lib/gift-card";
import { LoadingSpinner } from "@/components/LoadingSpinner";
import {
  deleteDocument,
  getDocument,
  getSession,
  listDocuments,
  MUSE_BOUNDARIES,
  MUSE_CATEGORIES,
  MUSE_TAGS,
  MUSE_THEMES,
  setDocument,
  type AppUser,
  type BookingRecord,
  type MuseRecord,
} from "@/lib/firebase";

interface ManagedUser extends AppUser {
  id: string;
  createdAt?: string;
}

interface Announcement {
  id: string;
  title: string;
  body: string;
  active: boolean;
}

interface GiftCardSubmission {
  bookingId: string;
  brand: string;
  submittedAt?: string;
  code?: string;
  imageDataUrl?: string;
}

interface MuseFormState {
  fullname: string;
  age: string;
  gender: string;
  sexualPreference: string;
  tagline: string;
  caste: string;
  nationality: string;
  bookingPrice: string;
  overnightPrice: string;
  rating: string;
  hourlyRate: string;
  theme: string;
  categories: string[];
  tags: string[];
  boundaries: string[];
}

const emptyMuse: MuseFormState = {
  fullname: "",
  age: "",
  gender: "Female",
  sexualPreference: String(DEFAULT_SEXUAL_PREFERENCE),
  tagline: "",
  caste: String(DEFAULT_CASTE),
  nationality: String(DEFAULT_NATIONALITY),
  bookingPrice: "",
  overnightPrice: "",
  rating: "",
  hourlyRate: String(DEFAULT_HOURLY_RATE),
  theme: "",
  categories: [],
  tags: [],
  boundaries: [],
};

export default function AdminPage() {
  const router = useRouter();
  const [admin, setAdmin] = useState<AppUser | null>(null);
  const [muses, setMuses] = useState<MuseRecord[]>([]);
  const [bookings, setBookings] = useState<BookingRecord[]>([]);
  const [clients, setClients] = useState<ManagedUser[]>([]);
  const [announcements, setAnnouncements] = useState<Announcement[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const [museForm, setMuseForm] = useState(emptyMuse);
  const [editingMuseId, setEditingMuseId] = useState<string | null>(null);
  const [mediaFiles, setMediaFiles] = useState<File[]>([]);
  const [announcementTitle, setAnnouncementTitle] = useState("");
  const [announcementBody, setAnnouncementBody] = useState("");
  const [siteName, setSiteName] = useState("Raw Desire");
  const [siteAnnouncement, setSiteAnnouncement] = useState("");
  const [supportEmail, setSupportEmail] = useState("");
  const [supportTelegram, setSupportTelegram] = useState("");
  const [supportWhatsApp, setSupportWhatsApp] = useState("");
  const [maintenanceMode, setMaintenanceMode] = useState(false);
  const [bitcoinAddress, setBitcoinAddress] = useState("");
  const [bitcoinQrUrl, setBitcoinQrUrl] = useState("");
  const [bitcoinQrFile, setBitcoinQrFile] = useState<File | null>(null);
  const [giftCardSubmissions, setGiftCardSubmissions] = useState<Record<string, GiftCardSubmission>>({});
  const [giftCardSubmissionLoadingId, setGiftCardSubmissionLoadingId] = useState<string | null>(null);

  async function loadData(user: AppUser) {
    const [allMuses, allUsers, allAnnouncements, allBookings, settings] = await Promise.all([
      listDocuments<MuseRecord>("muses", user),
      listDocuments<ManagedUser>("users", user),
      listDocuments<Announcement>("announcements", user),
      listDocuments<BookingRecord>("bookings", user),
      getDocument<{
        siteName?: string;
        announcement?: string;
        supportEmail?: string;
        supportTelegram?: string;
        supportWhatsApp?: string;
        maintenanceMode?: boolean;
        bitcoinAddress?: string;
        bitcoinQrUrl?: string;
      }>("settings", "platform", user),
    ]);
    setMuses(allMuses);
    setBookings(allBookings.sort((a, b) => b.createdAt.localeCompare(a.createdAt)));
    setClients(allUsers
      .map((item) => ({ ...item, uid: item.id }))
      .filter((item) => item.role === "client"));
    setAnnouncements(allAnnouncements);
    if (settings) {
      setSiteName(settings.siteName ?? "Raw Desire");
      setSiteAnnouncement(settings.announcement ?? "");
      setSupportEmail(settings.supportEmail ?? "");
      setSupportTelegram(settings.supportTelegram ?? "");
      setSupportWhatsApp(settings.supportWhatsApp ?? "");
      setMaintenanceMode(settings.maintenanceMode ?? false);
      setBitcoinAddress(settings.bitcoinAddress ?? "");
      setBitcoinQrUrl(settings.bitcoinQrUrl ?? "");
    }
  }

  useEffect(() => {
    let active = true;
    async function initialize() {
      try {
        const session = await getSession();
        if (!session) {
          router.replace("/auth");
          return;
        }
        if (session.role !== "admin" || session.status !== "active") {
          router.replace("/dashboard");
          return;
        }
        await loadData(session);
        if (active) setAdmin(session);
      } catch (caught) {
        if (active) setError(caught instanceof Error ? caught.message : "Unable to load administration data.");
      } finally {
        if (active) setLoading(false);
      }
    }
    void initialize();
    return () => { active = false; };
  }, [router]);

  async function refresh() {
    if (admin) await loadData(admin);
  }

  async function uploadMedia(files: File[], purpose: "muse" | "bitcoin-qr" = "muse") {
    if (files.length === 0) return [];
    if (!admin) throw new Error("Administrator session is required for media uploads.");
    const signatureResponse = await fetch("/api/admin/cloudinary-signature", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${admin.idToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ purpose }),
    });
    const uploadAuth = await signatureResponse.json() as {
      cloudName?: string;
      apiKey?: string;
      timestamp?: number;
      folder?: string;
      signature?: string;
      error?: string;
    };
    if (!signatureResponse.ok || !uploadAuth.cloudName || !uploadAuth.apiKey || !uploadAuth.timestamp || !uploadAuth.folder || !uploadAuth.signature) {
      throw new Error(uploadAuth.error ?? "Unable to authorize Cloudinary uploads.");
    }
    const { cloudName, apiKey, timestamp, folder, signature } = uploadAuth;
    return Promise.all(files.map(async (file) => {
      const body = new FormData();
      body.append("file", file);
      body.append("api_key", apiKey);
      body.append("timestamp", String(timestamp));
      body.append("folder", folder);
      body.append("signature", signature);
      const response = await fetch(`https://api.cloudinary.com/v1_1/${cloudName}/auto/upload`, { method: "POST", body });
      const data = await response.json() as { secure_url?: string; resource_type?: string; error?: { message?: string } };
      if (!response.ok || !data.secure_url) throw new Error(data.error?.message ?? `Cloudinary upload failed for ${file.name}.`);
      return { url: data.secure_url, type: data.resource_type === "video" ? "video" as const : "image" as const };
    }));
  }

  function editMuse(muse: MuseRecord) {
    setEditingMuseId(muse.id);
    setMuseForm({
      fullname: muse.fullname,
      age: typeof muse.age === "number" ? String(muse.age) : "",
      gender: muse.gender ?? "",
      sexualPreference: muse.sexualPreference ?? "",
      tagline: muse.tagline ?? "",
      caste: muse.caste ?? "",
      nationality: muse.nationality ?? "",
      bookingPrice: typeof muse.bookingPrice === "number" ? String(muse.bookingPrice) : "",
      overnightPrice: typeof muse.overnightPrice === "number" ? String(muse.overnightPrice) : "",
      rating: typeof muse.rating === "number" ? String(muse.rating) : "",
      hourlyRate: typeof muse.hourlyRate === "number" && muse.hourlyRate > 0
        ? String(muse.hourlyRate)
        : String(DEFAULT_HOURLY_RATE),
      theme: muse.theme ?? "",
      categories: muse.categories ?? [],
      tags: muse.tags ?? [],
      boundaries: muse.boundaries ?? [],
    });
    setMediaFiles([]);
  }

  function cancelMuseEdit() {
    setEditingMuseId(null);
    setMuseForm(emptyMuse);
    setMediaFiles([]);
  }

  async function saveMuse(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!admin) return;
    setError("");
    setNotice("");
    setBusy(true);
    try {
      if (mediaFiles.length > 6) throw new Error("Choose no more than six photos and videos.");
      const age = Number(museForm.age);
      if (!Number.isInteger(age) || age < 21) throw new Error("Muse age must be a whole number of at least 21.");
      const nationality = museForm.nationality.trim();
      if (!nationality) throw new Error("Enter a nationality.");

      const parseOptionalNumber = (value: string, label: string, minimum: number): number | null => {
        if (!value.trim()) return null;
        const parsed = Number(value);
        if (!Number.isFinite(parsed) || parsed < minimum) {
          throw new Error(`${label} must be at least ${minimum}.`);
        }
        return parsed;
      };
      const rating = museForm.rating.trim() ? Number(museForm.rating) : null;
      if (rating !== null && (!Number.isFinite(rating) || rating < 0 || rating > 5)) {
        throw new Error("Rating must be between 0 and 5.");
      }
      const hourlyRate = Number(museForm.hourlyRate);
      if (!Number.isFinite(hourlyRate) || hourlyRate < 1) {
        throw new Error("Hourly rate must be at least $1.");
      }

      const details = {
        fullname: museForm.fullname.trim(),
        age,
        nationality,
        gender: museForm.gender.trim(),
        sexualPreference: museForm.sexualPreference.trim(),
        tagline: museForm.tagline.trim(),
        caste: museForm.caste.trim(),
        bookingPrice: parseOptionalNumber(museForm.bookingPrice, "Booking price", 1),
        overnightPrice: parseOptionalNumber(museForm.overnightPrice, "Overnight price", 1),
        hourlyRate,
        rating,
        theme: museForm.theme,
        categories: museForm.categories,
        tags: museForm.tags,
        boundaries: museForm.boundaries,
      };

      if (editingMuseId) {
        const media = mediaFiles.length ? await uploadMedia(mediaFiles) : null;
        const currentMuse = muses.find((muse) => muse.id === editingMuseId);
        const changes = {
          ...details,
          ...(media && {
            media,
            profileImage: media.find((item) => item.type === "image")?.url ?? currentMuse?.profileImage ?? "",
          }),
        };
        if (!await updateMuse(editingMuseId, changes)) return;
      } else {
        const media = await uploadMedia(mediaFiles);
        const muse: Omit<MuseRecord, "id"> = {
          ...details,
          ...(media.find((item) => item.type === "image") && {
            profileImage: media.find((item) => item.type === "image")?.url,
          }),
          media,
          published: false,
          createdAt: new Date().toISOString(),
        };
        const id = crypto.randomUUID();
        await setDocument("muses", id, muse, admin);
        await refresh();
        setNotice("Muse profile created as unpublished.");
      }

      setEditingMuseId(null);
      setMuseForm(emptyMuse);
      setMediaFiles([]);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Unable to save muse profile.");
    } finally {
      setBusy(false);
    }
  }

  async function updateMuse(id: string, changes: Record<string, unknown>): Promise<boolean> {
    if (!admin) return false;
    setError("");
    setNotice("");
    try {
      await setDocument("muses", id, changes, admin);
      await refresh();
      if ("published" in changes) {
        setNotice(changes.published ? "Muse published." : "Muse unpublished.");
      } else if ("rating" in changes) {
        setNotice("Muse rating saved.");
      } else if ("overnightPrice" in changes) {
        setNotice("Overnight price saved.");
      } else {
        setNotice("Muse updated.");
      }
      return true;
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Unable to update muse.");
      return false;
    }
  }

  async function deleteMuse(muse: MuseRecord) {
    if (!admin || !window.confirm(`Delete the muse profile for ${muse.fullname}? This action cannot be undone.`)) return;
    setError("");
    setNotice("");
    try {
      await deleteDocument("muses", muse.id, admin);
      await refresh();
      setNotice("Muse deleted.");
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Unable to delete muse.");
    }
  }

  async function addAnnouncement(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!admin) return;
    setError("");
    try {
      const id = crypto.randomUUID();
      await setDocument("announcements", id, {
        title: announcementTitle.trim(),
        body: announcementBody.trim(),
        active: true,
        createdAt: new Date().toISOString(),
      }, admin);
      setAnnouncementTitle("");
      setAnnouncementBody("");
      await refresh();
      setNotice("Announcement published.");
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Unable to publish announcement.");
    }
  }

  async function updateClient(client: ManagedUser, changes: Record<string, unknown>) {
    if (!admin) return;
    setError("");
    setNotice("");
    try {
      if (changes.delete === true) {
        const response = await fetch("/api/admin/delete-user", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${admin.idToken}`,
          },
          body: JSON.stringify({ uid: client.uid }),
        });
        const result = await response.json() as { error?: string };
        if (!response.ok) throw new Error(result.error ?? "Unable to delete client account.");
      } else {
        await setDocument("users", client.uid, changes, admin);
      }
      await refresh();
      setNotice(changes.delete === true ? "Client account deleted." : "Client account updated.");
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Unable to update client.");
    }
  }

  async function saveSettings(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!admin) return;
    setError("");
    setNotice("");
    try {
      let nextQrUrl = bitcoinQrUrl;
      if (bitcoinQrFile) {
        if (!bitcoinQrFile.type.startsWith("image/")) {
          throw new Error("The Bitcoin QR upload must be an image.");
        }
        if (bitcoinQrFile.size > 10 * 1024 * 1024) {
          throw new Error("The Bitcoin QR image must be 10 MB or smaller.");
        }
        const [upload] = await uploadMedia([bitcoinQrFile], "bitcoin-qr");
        if (upload.type !== "image") throw new Error("The Bitcoin QR upload must be an image.");
        nextQrUrl = upload.url;
      }
      await setDocument("settings", "platform", {
        siteName: siteName.trim(),
        announcement: siteAnnouncement.trim(),
        supportEmail: supportEmail.trim(),
        supportTelegram: supportTelegram.trim(),
        supportWhatsApp: supportWhatsApp.trim(),
        maintenanceMode,
        bitcoinAddress: bitcoinAddress.trim(),
        bitcoinQrUrl: nextQrUrl,
      }, admin);
      setBitcoinQrUrl(nextQrUrl);
      setBitcoinQrFile(null);
      setNotice("Platform settings saved.");
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Unable to save platform settings.");
    }
  }

  async function reviewBitcoinPayment(booking: BookingRecord, approved: boolean) {
    if (!admin) return;
    setError("");
    setNotice("");
    try {
      await setDocument("bookings", booking.id, {
        paymentStatus: approved ? "paid" : "rejected",
        status: approved ? "requested" : "payment_rejected",
        bitcoinVerifiedAt: new Date().toISOString(),
        bitcoinVerifiedBy: admin.uid,
      }, admin);
      await refresh();
      setNotice(approved ? "Bitcoin payment verified." : "Bitcoin payment rejected.");
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Unable to update the Bitcoin payment.");
    }
  }

  async function loadGiftCardSubmission(booking: BookingRecord) {
    if (!admin) return;
    setError("");
    setGiftCardSubmissionLoadingId(booking.id);
    try {
      const response = await fetch("/api/admin/gift-card-submission", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${admin.idToken}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ bookingId: booking.id }),
      });
      const result = await response.json() as { submission?: GiftCardSubmission; error?: string };
      const submission = result.submission;
      if (!response.ok || !submission) {
        throw new Error(result.error ?? "Unable to load the gift-card submission.");
      }
      setGiftCardSubmissions((current) => ({ ...current, [booking.id]: submission }));
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Unable to load the gift-card submission.");
    } finally {
      setGiftCardSubmissionLoadingId(null);
    }
  }

  async function reviewGiftCardPayment(booking: BookingRecord, approved: boolean) {
    if (!admin) return;
    setError("");
    setNotice("");
    try {
      await setDocument("bookings", booking.id, {
        paymentStatus: approved ? "paid" : "rejected",
        status: approved ? "requested" : "payment_rejected",
        giftCardVerifiedAt: new Date().toISOString(),
        giftCardVerifiedBy: admin.uid,
      }, admin);
      await refresh();
      setNotice(approved ? "Gift-card payment verified." : "Gift-card payment rejected.");
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Unable to update the gift-card payment.");
    }
  }

  async function resolveRefundRequest(
    booking: BookingRecord,
    resolution: "refunded" | "declined",
  ) {
    if (!admin) return;
    if (resolution === "refunded" && booking.paymentStatus !== "paid") {
      setError("Only mark a refund as sent after a payment has been recorded and refunded.");
      return;
    }

    const confirmation = resolution === "refunded"
      ? "Confirm that you have processed this refund through the payment provider. This only records the result in Raw Desire."
      : "Close this refund request without issuing a refund?";
    if (!window.confirm(confirmation)) return;

    setError("");
    setNotice("");
    try {
      await setDocument("bookings", booking.id, {
        refundStatus: resolution,
        refundReviewedAt: new Date().toISOString(),
        refundReviewedBy: admin.uid,
        ...(resolution === "refunded" ? { paymentStatus: "refunded" } : {}),
      }, admin);
      await refresh();
      setNotice(resolution === "refunded" ? "Refund marked as sent." : "Refund request closed.");
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Unable to update the refund request.");
    }
  }

  function signOut() {
    localStorage.removeItem("raw-desire-session");
    router.replace("/");
  }

  if (loading) return <LoadingPage />;
  if (!admin) return <LoadingPage message={error || "Redirecting..."} />;

  return (
    <main className="min-h-screen bg-obsidian px-4 py-8 text-blush sm:px-6">
      <div className="mx-auto max-w-7xl">
        <header className="flex flex-wrap items-center justify-between gap-4 border-b silk-border pb-6">
          <div><Link href="/" className="font-serif text-xl tracking-[0.18em] text-champagne">RAW DESIRE</Link><p className="mt-1 text-xs text-muted-rose">Administration · {admin.email}</p></div>
          <div className="flex gap-2"><Link href="/" className="rounded-full border silk-border px-4 py-2 text-xs text-muted-rose">View site</Link><button onClick={signOut} className="rounded-full border silk-border px-4 py-2 text-xs text-muted-rose">Sign out</button></div>
        </header>
        <div className="mt-8">
          <p className="text-[11px] uppercase tracking-[0.22em] text-champagne">Control room</p>
          <h1 className="mt-1 font-serif text-4xl sm:text-5xl">Platform administration</h1>
          {error && <p role="alert" className="mt-5 rounded-xl border border-scarlet/40 bg-crimson/20 p-3 text-sm">{error}</p>}
          {notice && <p role="status" aria-live="polite" className="fixed right-4 top-4 z-50 max-w-md rounded-xl border border-champagne/40 bg-obsidian/95 p-4 text-sm text-champagne shadow-lg backdrop-blur">{notice}</p>}
        </div>

        <nav aria-label="Admin dashboard sections" className="sticky top-0 z-30 mt-6 border-y silk-border bg-obsidian/95 py-3 backdrop-blur">
          <div className="flex gap-2 overflow-x-auto">
            <a href="#muses" className="shrink-0 rounded-full border silk-border px-4 py-2 text-xs text-champagne focus-visible:outline-2 focus-visible:outline-champagne">Muse management</a>
            <a href="#announcements" className="shrink-0 rounded-full border silk-border px-4 py-2 text-xs text-champagne focus-visible:outline-2 focus-visible:outline-champagne">Announcements</a>
            <a href="#bookings" className="shrink-0 rounded-full border silk-border px-4 py-2 text-xs text-champagne focus-visible:outline-2 focus-visible:outline-champagne">Bookings &amp; payments</a>
            <a href="#clients" className="shrink-0 rounded-full border silk-border px-4 py-2 text-xs text-champagne focus-visible:outline-2 focus-visible:outline-champagne">Clients</a>
            <a href="#settings" className="shrink-0 rounded-full border silk-border px-4 py-2 text-xs text-champagne focus-visible:outline-2 focus-visible:outline-champagne">Platform settings</a>
          </div>
        </nav>

        <section id="muses" className="mt-8 grid scroll-mt-24 gap-8 xl:grid-cols-2">
          <section className="rounded-3xl border silk-border glass-boudoir p-6">
            <h2 className="font-serif text-3xl">{editingMuseId ? "Edit muse details" : "Create a muse"}</h2>
            <p className="mt-1 text-sm text-muted-rose">
              Age and nationality are required and shown on client-facing profiles.
              {editingMuseId ? " Leave the gallery upload empty to keep its current media." : " New profiles start unpublished."}
            </p>
            <form onSubmit={saveMuse} className="mt-5 space-y-4">
              <div className="grid gap-3 sm:grid-cols-2">
                <AdminField label="Full name *"><input required value={museForm.fullname} onChange={(e) => setMuseForm({ ...museForm, fullname: e.target.value })} className={inputStyle} /></AdminField>
                <AdminField label="Age *">
                  <input required min="21" step="1" type="number" value={museForm.age} onChange={(e) => setMuseForm({ ...museForm, age: e.target.value })} className={inputStyle} />
                </AdminField>
                <AdminField label="Gender">
                  <select value={museForm.gender} onChange={(e) => setMuseForm({ ...museForm, gender: e.target.value })} className={inputStyle}>
                    <option>Female</option>
                    <option>Male</option>
                    <option>Other</option></select></AdminField>
                <AdminField label="Sexual preference"><input value={museForm.sexualPreference} onChange={(e) => setMuseForm({ ...museForm, sexualPreference: e.target.value })} className={inputStyle} /></AdminField>
                <AdminField label="Caste"><input value={museForm.caste} onChange={(e) => setMuseForm({ ...museForm, caste: e.target.value })} className={inputStyle} /></AdminField>
                <AdminField label="Nationality *">
                  <input required value={museForm.nationality} onChange={(e) => setMuseForm({ ...museForm, nationality: e.target.value })} className={inputStyle}/>
                </AdminField>

                <AdminField label="Booking price">
                  <input min="1" step="0.01" type="number" value={museForm.bookingPrice} onChange={(e) => setMuseForm({ ...museForm, bookingPrice: e.target.value })} className={inputStyle} /></AdminField>
                <AdminField label="Overnight price (USD)"><input min="1" step="0.01" type="number" value={museForm.overnightPrice} onChange={(e) => setMuseForm({ ...museForm, overnightPrice: e.target.value })} className={inputStyle} /></AdminField>
                <AdminField label="Hourly rate (USD) *"><input required min="1" step="0.01" type="number" value={museForm.hourlyRate} onChange={(e) => setMuseForm({ ...museForm, hourlyRate: e.target.value })} className={inputStyle} /></AdminField>
                <AdminField label="Rating (0–5)"><input min="0" max="5" step="0.01" type="number" value={museForm.rating} onChange={(e) => setMuseForm({ ...museForm, rating: e.target.value })} className={inputStyle} /></AdminField>
                <AdminField label="Theme"><select value={museForm.theme} onChange={(e) => setMuseForm({ ...museForm, theme: e.target.value })} className={inputStyle}><option value="">Select theme</option>{MUSE_THEMES.map((theme) => <option key={theme}>{theme}</option>)}</select></AdminField>
              </div>
              <AdminField label="Tagline"><textarea rows={2} value={museForm.tagline} onChange={(e) => setMuseForm({ ...museForm, tagline: e.target.value })} className={inputStyle} /></AdminField>
              <OptionPicker label="Categories" options={MUSE_CATEGORIES} values={museForm.categories} onChange={(categories) => setMuseForm({ ...museForm, categories })} />
              <OptionPicker label="Tags" options={MUSE_TAGS} values={museForm.tags} onChange={(tags) => setMuseForm({ ...museForm, tags })} />
              <OptionPicker label="Boundaries" options={MUSE_BOUNDARIES} values={museForm.boundaries} onChange={(boundaries) => setMuseForm({ ...museForm, boundaries })} />
              <AdminField label={`${editingMuseId ? "Replace gallery" : "Photos and videos"} (maximum 6 · ${mediaFiles.length} selected)`}>
                <input type="file" accept="image/*,video/*" multiple onChange={(event) => {
                  const selected = Array.from(event.target.files ?? []);
                  if (selected.length > 6) {
                    setError("Choose no more than six photos and videos.");
                    setMediaFiles(selected);
                  } else {
                    setError("");
                    setMediaFiles(selected);
                  }
                }} className={inputStyle} />
              </AdminField>
              <div className="flex flex-wrap gap-3">
                <button disabled={busy} className="rounded-full bg-linear-to-r from-crimson to-scarlet px-6 py-3 text-sm font-bold text-white disabled:opacity-50">
                  {busy ? "Uploading and saving..." : editingMuseId ? "Save muse changes" : "Create unpublished muse"}
                </button>
                {editingMuseId && <button type="button" disabled={busy} onClick={cancelMuseEdit} className="rounded-full border silk-border px-6 py-3 text-sm font-semibold text-muted-rose disabled:opacity-50">Cancel edit</button>}
              </div>
            </form>
          </section>

          <section className="space-y-8">
            <section className="rounded-3xl border silk-border glass-boudoir p-6">
              <h2 className="font-serif text-3xl">Muse roster <span className="font-sans text-sm text-muted-rose">({muses.length})</span></h2>
              <div className="mt-4 max-h-105 space-y-3 overflow-y-auto pr-1">
                {muses.map((muse) => <article key={muse.id} className="rounded-2xl border silk-border bg-obsidian/50 p-4">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <h3 className="font-serif text-xl">{muse.fullname}</h3>
                      <p className="text-sm text-muted-rose">
                        Age {muse.age ?? "not set"} · {muse.nationality || "Nationality not set"} · {muse.gender || "Gender not set"} · {muse.published ? "Published" : "Unpublished"} · ★ {muse.rating ?? "—"}
                      </p>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <button onClick={() => editMuse(muse)} className="rounded-full border silk-border px-3 py-1.5 text-sm font-semibold text-champagne">Edit details</button>
                      <button onClick={() => void updateMuse(muse.id, { published: !muse.published })} className="rounded-full border silk-border px-3 py-1.5 text-xs text-champagne">{muse.published ? "Unpublish" : "Publish"}</button>
                      <button onClick={() => void deleteMuse(muse)} className="rounded-full border border-scarlet/40 px-3 py-1.5 text-xs text-blush">Delete</button>
                    </div>
                  </div>
                  <div className="mt-3 flex items-center gap-2"><label className="text-xs text-muted-rose">Rating</label><input aria-label={`Rating for ${muse.fullname}`} min="0" max="5" step="0.01" type="number" defaultValue={muse.rating ?? ""} id={`rating-${muse.id}`} className={inputStyle + " w-24"} /><button onClick={() => {
                    const input = document.getElementById(`rating-${muse.id}`) as HTMLInputElement | null;
                    const rating = Number(input?.value);
                    if (input?.value && rating >= 0 && rating <= 5) void updateMuse(muse.id, { rating });
                    else setError("Rating must be between 0 and 5.");
                  }} className="rounded-full border silk-border px-3 py-2 text-xs hover:cursor-pointer">Save rating</button></div>
                  <div className="mt-3 flex items-center gap-2"><label htmlFor={`overnight-${muse.id}`} className="text-xs text-muted-rose">Overnight USD</label><input aria-label={`Overnight price for ${muse.fullname}`} min="1" step="0.01" type="number" defaultValue={muse.overnightPrice ?? ""} id={`overnight-${muse.id}`} className={inputStyle + " w-28"} /><button onClick={() => {
                    const input = document.getElementById(`overnight-${muse.id}`) as HTMLInputElement | null;
                    const price = Number(input?.value);
                    if (input?.value && Number.isFinite(price) && price >= 1) void updateMuse(muse.id, { overnightPrice: price });
                    else setError("Overnight price must be at least $1.");
                  }} className="rounded-full border silk-border px-3 py-2 text-xs hover:cursor-pointer">Save overnight</button></div>
                </article>)}
                {!muses.length && <p className="text-sm text-muted-rose">No muse profiles yet.</p>}
              </div>
            </section>

            <section id="announcements" className="scroll-mt-24 rounded-3xl border silk-border glass-boudoir p-6">
              <h2 className="font-serif text-3xl">Announcements</h2>
              <form onSubmit={addAnnouncement} className="mt-4 space-y-3">
                <input required value={announcementTitle} onChange={(e) => setAnnouncementTitle(e.target.value)} placeholder="Announcement title" className={inputStyle} />
                <textarea required rows={2} value={announcementBody} onChange={(e) => setAnnouncementBody(e.target.value)} placeholder="Message for the platform" className={inputStyle} />
                <button className="rounded-full border border-champagne/40 px-5 py-2 text-xs uppercase tracking-wider text-champagne">Publish announcement</button>
              </form>
              <div className="mt-4 space-y-2">{announcements.map((announcement) => <div key={announcement.id} className="flex items-start justify-between gap-3 rounded-xl border silk-border p-3"><div><p className="text-sm text-blush">{announcement.title}</p><p className="text-xs text-muted-rose">{announcement.body}</p></div><button onClick={() => void updateAnnouncement(admin, announcement.id, !announcement.active, refresh, setError, setNotice)} className="text-xs text-champagne">{announcement.active ? "Hide" : "Show"}</button></div>)}</div>
            </section>
          </section>
        </section>

        <section id="bookings" className="mt-8 scroll-mt-24 rounded-3xl border silk-border glass-boudoir p-6">
          <h2 className="font-serif text-3xl">Booking and payment review <span className="font-sans text-sm text-muted-rose">({bookings.length})</span></h2>
          <div className="mt-4 space-y-3">
            {bookings.map((booking) => {
              const submission = giftCardSubmissions[booking.id];
              return <article key={booking.id} className="rounded-2xl border silk-border bg-obsidian/50 p-4">
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div>
                    <p className="font-medium text-blush">{booking.museName} · {booking.bookingType === "overnight" ? "Overnight" : `${booking.durationMinutes} min session`}</p>
                    <p className="mt-1 text-xs text-muted-rose">
                      Meeting: {booking.meetingDate
                        ? `${booking.meetingDate} at ${booking.slot}`
                        : booking.bookingType === "session" ? `Date to be arranged · preferred time ${booking.slot}` : `Date pending · ${booking.slot}`} · {booking.paymentMethod === "giftcard"
                        ? `$${booking.paymentAmountDue ?? booking.estimatedTotal} USD gift card / $${booking.estimatedTotal} booking`
                        : `$${booking.estimatedTotal} USD`} · {booking.paymentMethod} / {booking.paymentStatus}
                    </p>
                    {(booking.contactPhone || booking.contactEmail) && <p className="mt-1 text-xs text-muted-rose">Client contact: {[booking.contactPhone, booking.contactEmail].filter(Boolean).join(" · ")}</p>}
                    {booking.hotelAddress && <p className="mt-1 break-words text-xs text-muted-rose">Hotel / meeting address: {booking.hotelAddress}</p>}
                    <p className="mt-1 text-[11px] text-muted-rose">Client: {booking.clientUid} · Ref: {booking.id}</p>
                    {booking.refundStatus && <p className="mt-2 text-sm text-champagne">
                      Refund: {booking.refundStatus}{booking.refundRequestedAt ? ` · Requested ${new Date(booking.refundRequestedAt).toLocaleString()}` : ""}
                    </p>}
                    {booking.refundStatus === "requested" && <div className="mt-2 space-y-2">
                      <p className="text-sm text-muted-rose">
                        Process any refund with the original payment provider first. These controls only record the outcome.
                      </p>
                      <div className="flex flex-wrap gap-2">
                        {booking.paymentStatus === "paid" && <button
                          onClick={() => void resolveRefundRequest(booking, "refunded")}
                          className="rounded-full border border-champagne/40 px-4 py-2 text-xs text-champagne"
                        >
                          Mark refund sent
                        </button>}
                        <button
                          onClick={() => void resolveRefundRequest(booking, "declined")}
                          className="rounded-full border border-scarlet/40 px-4 py-2 text-xs text-blush"
                        >
                          Close request
                        </button>
                      </div>
                    </div>}
                    {booking.paymentMethod === "bitcoin" && <>
                      <p className="mt-2 break-all text-xs text-champagne">BTC amount: {booking.bitcoinAmount ?? "—"} · TXID: {booking.bitcoinTxId ?? "Not submitted"}</p>
                      <p className="mt-1 text-[11px] text-muted-rose">Quoted {booking.bitcoinQuotedAt ? new Date(booking.bitcoinQuotedAt).toLocaleString() : "—"} at ${booking.bitcoinUsdRate?.toLocaleString() ?? "—"} USD/BTC</p>
                    </>}
                    {booking.paymentMethod === "giftcard" && <>
                      <p className="mt-2 text-xs text-champagne">
                        Gift card: {getGiftCardBrandLabel(booking.giftCardBrand)} · rounded amount due: ${booking.paymentAmountDue ?? booking.estimatedTotal}
                      </p>
                      {booking.paymentStatus === "verification_pending" && <>
                        <p className="mt-1 text-[11px] text-muted-rose">
                          Verify the card and confirm its value covers the rounded amount before approving.
                        </p>
                        <button
                          type="button"
                          disabled={giftCardSubmissionLoadingId === booking.id}
                          onClick={() => void loadGiftCardSubmission(booking)}
                          className="mt-2 rounded-full border border-champagne/40 px-4 py-2 text-xs text-champagne disabled:opacity-50"
                        >
                          {giftCardSubmissionLoadingId === booking.id
                            ? "Loading submission..."
                            : submission ? "Refresh submission" : "View gift-card submission"}
                        </button>
                        {submission && <div className="mt-3 space-y-2 rounded-xl border silk-border bg-obsidian/70 p-3">
                          <p className="text-xs text-muted-rose">
                            Submitted {submission.submittedAt ? new Date(submission.submittedAt).toLocaleString() : "—"}
                          </p>
                          {submission.code && <p className="break-all font-mono text-sm text-blush">Code: {submission.code}</p>}
                          {submission.imageDataUrl && <Image
                            src={submission.imageDataUrl}
                            alt="Client-submitted gift-card image"
                            width={700}
                            height={450}
                            unoptimized
                            className="max-h-80 w-auto rounded-lg object-contain"
                          />}
                        </div>}
                      </>}
                    </>}
                  </div>
                  {booking.paymentMethod === "bitcoin" && booking.paymentStatus === "verification_pending" && <div className="flex gap-2">
                    <button onClick={() => void reviewBitcoinPayment(booking, true)} className="rounded-full border border-champagne/40 px-4 py-2 text-xs text-champagne">Verify payment</button>
                    <button onClick={() => void reviewBitcoinPayment(booking, false)} className="rounded-full border border-scarlet/40 px-4 py-2 text-xs text-blush">Reject</button>
                  </div>}
                  {booking.paymentMethod === "giftcard" && booking.paymentStatus === "verification_pending" && <div className="flex gap-2">
                    <button disabled={!submission} onClick={() => void reviewGiftCardPayment(booking, true)} className="rounded-full border border-champagne/40 px-4 py-2 text-xs text-champagne disabled:opacity-50">Verify payment</button>
                    <button disabled={!submission} onClick={() => void reviewGiftCardPayment(booking, false)} className="rounded-full border border-scarlet/40 px-4 py-2 text-xs text-blush disabled:opacity-50">Reject</button>
                  </div>}
                </div>
              </article>;
            })}
            {!bookings.length && <p className="text-sm text-muted-rose">No bookings have been submitted.</p>}
          </div>
        </section>

        <section className="mt-8 grid gap-8 xl:grid-cols-2">
          <section id="clients" className="scroll-mt-24 rounded-3xl border silk-border glass-boudoir p-6">
            <h2 className="font-serif text-3xl">Client accounts <span className="font-sans text-sm text-muted-rose">({clients.length})</span></h2>
            <div className="mt-4 space-y-3">
              {clients.map((client) => <article key={client.uid} className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border silk-border bg-obsidian/50 p-4">
                <div className="flex w-full flex-wrap items-center justify-between gap-3">
                  <div><p className="text-sm">{client.username || client.email}</p><p className="text-xs text-muted-rose">{client.email} · {client.status}{client.deletionRequested ? " · deletion requested" : ""}</p></div>
                  <div className="flex gap-2">
                    <button onClick={() => void updateClient(client, { status: client.status === "suspended" ? "active" : "suspended" })} className="rounded-full border silk-border px-3 py-1.5 text-xs text-champagne">{client.status === "suspended" ? "Reactivate" : "Suspend"}</button>
                    <button onClick={() => {
                      if (window.confirm(`Delete the Raw Desire profile for ${client.email}?`)) void updateClient(client, { delete: true });
                    }} className="rounded-full border border-scarlet/40 px-3 py-1.5 text-xs">Delete</button>
                  </div>
                </div>
                <details className="w-full border-t silk-border pt-3">
                  <summary className="cursor-pointer text-xs text-champagne">View profile details</summary>
                  <dl className="mt-3 grid gap-3 text-xs sm:grid-cols-2">
                    <div><dt className="text-muted-rose">Username</dt><dd className="mt-1 break-words text-blush">{client.username || "—"}</dd></div>
                    <div><dt className="text-muted-rose">Email</dt><dd className="mt-1 break-words text-blush">{client.email || "—"}</dd></div>
                    <div><dt className="text-muted-rose">Date of birth</dt><dd className="mt-1 text-blush">{client.dob || "—"}</dd></div>
                    <div><dt className="text-muted-rose">Nationality</dt><dd className="mt-1 text-blush">{client.nationality || "—"}</dd></div>
                    <div><dt className="text-muted-rose">Gender</dt><dd className="mt-1 text-blush">{client.gender || "—"}</dd></div>
                    <div><dt className="text-muted-rose">Sexual orientation</dt><dd className="mt-1 text-blush">{client.sexualOrientation || "—"}</dd></div>
                    <div><dt className="text-muted-rose">Joined</dt><dd className="mt-1 text-blush">{client.createdAt ? new Date(client.createdAt).toLocaleString() : "—"}</dd></div>
                    <div><dt className="text-muted-rose">Favourite muses</dt><dd className="mt-1 break-words text-blush">{(client.favorites ?? []).map((favoriteId) => muses.find((muse) => muse.id === favoriteId)?.fullname ?? favoriteId).join(", ") || "None"}</dd></div>
                  </dl>
                </details>
              </article>)}
              {!clients.length && <p className="text-sm text-muted-rose">No clients registered yet.</p>}
            </div>
          </section>

          <form id="settings" onSubmit={saveSettings} className="h-fit scroll-mt-24 rounded-3xl border silk-border glass-boudoir p-6">
            <h2 className="font-serif text-3xl">Platform settings</h2>
            <div className="mt-4 space-y-4">
              <AdminField label="Platform name"><input value={siteName} onChange={(e) => setSiteName(e.target.value)} className={inputStyle} /></AdminField>
              <AdminField label="Landing page announcement"><textarea rows={3} value={siteAnnouncement} onChange={(e) => setSiteAnnouncement(e.target.value)} className={inputStyle} /></AdminField>
              <AdminField label="Support email"><input type="email" autoComplete="email" value={supportEmail} onChange={(e) => setSupportEmail(e.target.value)} placeholder="support@example.com" className={inputStyle} /></AdminField>
              <AdminField label="Support Telegram username or link"><input value={supportTelegram} onChange={(e) => setSupportTelegram(e.target.value)} placeholder="@username or https://t.me/username" className={inputStyle} /></AdminField>
              <AdminField label="Support WhatsApp number (include country code)"><input type="tel" autoComplete="tel" value={supportWhatsApp} onChange={(e) => setSupportWhatsApp(e.target.value)} placeholder="+1 555 123 4567" className={inputStyle} /></AdminField>
              <AdminField label="Bitcoin payment address"><input value={bitcoinAddress} onChange={(e) => setBitcoinAddress(e.target.value)} placeholder="BTC wallet address" className={inputStyle} /></AdminField>
              <AdminField label="Bitcoin QR code image"><input type="file" accept="image/*" onChange={(event) => {
                const file = event.target.files?.[0] ?? null;
                setBitcoinQrFile(file);
                if (file && file.size > 10 * 1024 * 1024) setError("The Bitcoin QR image must be 10 MB or smaller.");
                else setError("");
              }} className={inputStyle} /></AdminField>
              {bitcoinQrFile && <p className="text-xs text-muted-rose">Selected: {bitcoinQrFile.name}</p>}
              {bitcoinQrUrl && <a href={bitcoinQrUrl} target="_blank" rel="noreferrer" className="text-xs text-champagne underline">View current Bitcoin QR code</a>}
              <label className="flex items-center gap-3 text-sm text-muted-rose"><input type="checkbox" checked={maintenanceMode} onChange={(e) => setMaintenanceMode(e.target.checked)} /> Maintenance mode</label>
              <button className="rounded-full bg-linear-to-r from-crimson to-scarlet px-6 py-3 text-xs uppercase tracking-wider text-white">Save settings</button>
            </div>
          </form>
        </section>
      </div>
    </main>
  );
}

const inputStyle = "mt-1.5 block w-full rounded-xl border silk-border bg-obsidian/75 px-3 py-2.5 text-sm text-blush focus:border-champagne/50 focus:outline-none";

function AdminField({ label, children }: { label: string; children: React.ReactNode }) {
  return <label className="block text-xs uppercase tracking-wider text-muted-rose">{label}{children}</label>;
}

function OptionPicker({ label, options, values, onChange }: { label: string; options: string[]; values: string[]; onChange: (value: string[]) => void }) {
  return <fieldset><legend className="text-xs uppercase tracking-wider text-muted-rose">{label}</legend><div className="mt-2 flex flex-wrap gap-x-4 gap-y-2">{options.map((option) => <label key={option} className="flex items-center gap-1.5 text-xs text-blush"><input type="checkbox" checked={values.includes(option)} onChange={(event) => onChange(event.target.checked ? [...values, option] : values.filter((item) => item !== option))} />{option}</label>)}</div></fieldset>;
}

async function updateAnnouncement(user: AppUser, id: string, active: boolean, refresh: () => Promise<void>, setError: (message: string) => void, setNotice: (message: string) => void) {
  setError("");
  setNotice("");
  try {
    await setDocument("announcements", id, { active }, user);
    await refresh();
    setNotice(active ? "Announcement shown." : "Announcement hidden.");
  } catch (caught) {
    setError(caught instanceof Error ? caught.message : "Unable to update announcement.");
  }
}

function LoadingPage({ message = "Loading administration..." }: { message?: string }) {
  return <main className="grid min-h-screen place-items-center bg-obsidian p-6 text-sm text-muted-rose">
    <LoadingSpinner label={message} />
  </main>;
}
