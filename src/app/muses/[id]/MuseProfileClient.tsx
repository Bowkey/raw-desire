"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { DEFAULT_HOURLY_RATE, MODELS } from "@/data/models";
import { BookingModal } from "@/components/BookingModal";
import { LoadingSpinner } from "@/components/LoadingSpinner";
import {
  getDocument,
  getSession,
  isFirebaseConfigured,
  mapMuseToModel,
  saveSession,
  setDocument,
  type AppUser,
  type MuseRecord,
} from "@/lib/firebase";

function fallbackMuse(id: string): MuseRecord | null {
  const model = MODELS.find((item) => item.id === id);
  if (!model) return null;
  return {
    id: model.id,
    fullname: model.name,
    age: model.age,
    tagline: model.tagline,
    nationality: model.nationality,
    rating: model.rating,
    bookingPrice: model.baseRate30Min,
    hourlyRate: model.hourlyRate,
    categories: model.categories,
    tags: model.tags,
    boundaries: [model.boundaries],
    theme: model.theme,
    profileImage: model.profileImage,
    published: true,
  };
}

export default function MusePage({ id }: { id: string }) {
  const router = useRouter();
  const [muse, setMuse] = useState<MuseRecord | null>(null);
  const [user, setUser] = useState<AppUser | null>(null);
  const [bookingOpen, setBookingOpen] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [sessionError, setSessionError] = useState("");
  const [favoriteBusy, setFavoriteBusy] = useState(false);

  useEffect(() => {
    let active = true;

    async function loadProfile() {
      try {
        let profile: MuseRecord | null;
        if (isFirebaseConfigured) {
          profile = await getDocument<MuseRecord>("muses", id, null);
          if (profile) profile = { ...profile, id };
          if (!profile?.published) profile = null;
        } else {
          profile = fallbackMuse(id);
        }

        if (active) {
          setMuse(profile);
          if (!profile) setError("This muse profile is unavailable.");
        }

        try {
          const currentUser = await getSession();
          if (active) setUser(currentUser);
        } catch (caught) {
          if (active) setSessionError(caught instanceof Error ? caught.message : "Unable to verify your saved favourites.");
        }
      } catch (caught) {
        if (active) setError(caught instanceof Error ? caught.message : "Unable to load this muse profile.");
      } finally {
        if (active) setLoading(false);
      }
    }

    void loadProfile();
    return () => { active = false; };
  }, [id]);

  const gallery = useMemo(() => {
    if (!muse) return [];
    const items = [
      ...(muse.profileImage ? [{ url: muse.profileImage, type: "image" as const }] : []),
      ...(muse.media ?? []),
    ];
    return items.filter((item, index) => items.findIndex((candidate) => candidate.url === item.url) === index);
  }, [muse]);

  async function toggleFavorite() {
    if (!muse || favoriteBusy) return;
    setFavoriteBusy(true);
    setError("");
    try {
      const currentUser = user ?? await getSession();
      if (!currentUser || currentUser.role !== "client" || currentUser.status !== "active") {
        router.push("/auth");
        return;
      }
      const favorites = currentUser.favorites ?? [];
      const updated = {
        ...currentUser,
        favorites: favorites.includes(muse.id)
          ? favorites.filter((favoriteId) => favoriteId !== muse.id)
          : [...favorites, muse.id],
      };
      await setDocument("users", currentUser.uid, { favorites: updated.favorites }, currentUser);
      saveSession(updated);
      setUser(updated);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Unable to update your favourites.");
    } finally {
      setFavoriteBusy(false);
    }
  }

  const isFavorite = Boolean(muse && user?.favorites?.includes(muse.id));

  return (
    <main className="relative min-h-screen overflow-hidden bg-obsidian px-4 py-6 text-blush sm:px-6 sm:py-8">
      <div className="pointer-events-none fixed inset-0 velvet-glow" />
      <div className="relative z-10 mx-auto max-w-7xl">
        <BookingModal
          key={bookingOpen ? muse?.id ?? "booking" : "closed"}
          model={bookingOpen && muse ? mapMuseToModel(muse) : null}
          onClose={() => setBookingOpen(false)}
        />
        <header className="flex items-center justify-between gap-4 border-b silk-border pb-5">
          <Link href="/" className="font-serif text-xl tracking-[0.18em] text-champagne">RAW DESIRE</Link>
          <Link href="/dashboard" className="text-xs uppercase tracking-wider text-muted-rose transition-colors hover:text-champagne">
            ← Browse muses
          </Link>
        </header>

        {loading ? (
          <div className="grid min-h-[65vh] place-items-center text-sm text-muted-rose">
            <LoadingSpinner label="Loading muse profile..." />
          </div>
        ) : !muse ? (
          <section className="mx-auto mt-16 max-w-xl rounded-3xl border silk-border glass-boudoir p-8 text-center">
            <p className="text-[11px] uppercase tracking-[0.22em] text-champagne">Profile unavailable</p>
            <h1 className="mt-3 font-serif text-3xl">We couldn&apos;t find this muse</h1>
            <p role="alert" className="mt-3 text-sm text-muted-rose">{error}</p>
            <Link href="/#models" className="mt-6 inline-flex rounded-full border border-champagne/40 px-5 py-2.5 text-xs uppercase tracking-wider text-champagne">
              Return to the roster
            </Link>
          </section>
        ) : (
          <>
            <section className="mt-7 grid overflow-hidden rounded-3xl border silk-border glass-boudoir lg:grid-cols-[0.95fr_1.05fr]">
              <div
                role="img"
                aria-label={`Portrait of ${muse.fullname}`}
                className="min-h-90 bg-cover sm:min-h-120"
                style={{
                  backgroundImage: muse.profileImage
                    ? `linear-gradient(0deg,rgba(251,247,245,.88),rgba(251,247,245,.02)),url("${muse.profileImage}")`
                    : "radial-gradient(circle at 50% 35%,rgba(185,82,110,.25),transparent 40%),linear-gradient(135deg,#f7eef0,#fbf7f5)",
                  backgroundPosition: "center 20%",
                }}
              />
              <div className="flex flex-col justify-center p-6 sm:p-10 lg:p-12">
                <p className="text-sm font-semibold uppercase tracking-[0.12em] text-champagne">
                  {muse.caste || "Muse profile"} · Nationality: {muse.nationality || "Not listed"} · Age: {muse.age ?? "Not listed"}
                </p>
                <h1 className="mt-3 font-serif text-5xl sm:text-6xl">{muse.fullname}</h1>
                <p className="mt-4 text-base leading-relaxed text-muted-rose">
                  {muse.tagline || "Explore this muse's private profile and available media."}
                </p>

                <div className="mt-6 flex flex-wrap gap-2">
                  {(muse.categories ?? []).map((category) => (
                    <span key={category} className="rounded-full border silk-border bg-obsidian/50 px-3 py-1.5 text-xs text-blush">
                      {category}
                    </span>
                  ))}
                  {(muse.tags ?? []).map((tag) => (
                    <span key={tag} className="rounded-full border border-rose-900/50 bg-oxblood/60 px-3 py-1.5 text-xs text-blush/90">
                      {tag}
                    </span>
                  ))}
                </div>

                <div className="mt-8 grid grid-cols-2 gap-3">
                  <div className="rounded-2xl border silk-border bg-obsidian/50 p-4">
                    <p className="text-xs font-semibold uppercase tracking-wider text-muted-rose">Nationality</p>
                    <p className="mt-1 text-base font-semibold text-blush">{muse.nationality || "Not listed"}</p>
                  </div>
                  <div className="rounded-2xl border silk-border bg-obsidian/50 p-4">
                    <p className="text-xs font-semibold uppercase tracking-wider text-muted-rose">Age</p>
                    <p className="mt-1 text-base font-semibold text-blush">{muse.age ?? "Not listed"}</p>
                  </div>
                  <div className="rounded-2xl border silk-border bg-obsidian/50 p-4">
                    <p className="text-[10px] uppercase tracking-wider text-muted-rose">Rating</p>
                    <p className="mt-1 font-serif text-2xl text-champagne">
                      {muse.rating ? `★ ${muse.rating.toFixed(2)}` : "New muse"}
                    </p>
                  </div>
                  <div className="rounded-2xl border silk-border bg-obsidian/50 p-4">
                    <p className="text-[10px] uppercase tracking-wider text-muted-rose">Private session</p>
                    <p className="mt-1 font-serif text-2xl text-champagne">
                      {muse.bookingPrice ? `$${muse.bookingPrice}` : "On request"}
                    </p>
                  </div>
                </div>

                <div className="mt-7 flex flex-wrap gap-3">
                  <button
                    type="button"
                    onClick={() => setBookingOpen(true)}
                    className="rounded-full bg-linear-to-r from-crimson to-scarlet px-6 py-3 text-xs font-semibold uppercase tracking-wider text-white"
                  >
                    Request a session
                  </button>
                  <button
                    type="button"
                    aria-pressed={isFavorite}
                    disabled={favoriteBusy}
                    onClick={() => void toggleFavorite()}
                    className="rounded-full border border-champagne/35 px-5 py-3 text-xs uppercase tracking-wider text-champagne transition-colors hover:bg-champagne/10 disabled:opacity-60"
                  >
                    {isFavorite ? "♥ Saved to favourites" : "♡ Add to favourites"}
                  </button>
                </div>
                {(error || sessionError) && (
                  <p role="alert" className="mt-4 rounded-xl border border-scarlet/40 bg-crimson/20 p-3 text-xs text-blush">
                    {error || sessionError}
                  </p>
                )}
              </div>
            </section>

            <section className="mt-12">
              <div className="flex flex-wrap items-end justify-between gap-3">
                <div>
                  <p className="text-[11px] uppercase tracking-[0.22em] text-champagne">A closer look</p>
                  <h2 className="mt-1 font-serif text-4xl">Photo & video gallery</h2>
                </div>
                <p className="text-sm text-muted-rose">{gallery.length} {gallery.length === 1 ? "piece" : "pieces"}</p>
              </div>
              {gallery.length ? (
                <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                  {gallery.map((item, index) => (
                    <figure key={item.url} className="group overflow-hidden rounded-2xl border silk-border bg-velvet">
                      {item.type === "video" ? (
                        <video
                          controls
                          playsInline
                          preload="metadata"
                          aria-label={`${muse.fullname} gallery video ${index + 1}`}
                          className="aspect-[4/5] w-full bg-obsidian object-cover"
                        >
                          <source src={item.url} />
                          Your browser does not support video playback.
                        </video>
                      ) : (
                        <div
                          role="img"
                          aria-label={`${muse.fullname} gallery photo ${index + 1}`}
                          className="aspect-[4/5] w-full bg-cover transition-transform duration-500 group-hover:scale-[1.02]"
                          style={{
                            backgroundImage: `url("${item.url}")`,
                            backgroundPosition: "center 20%",
                          }}
                        />
                      )}
                    </figure>
                  ))}
                </div>
              ) : (
                <div className="mt-6 rounded-2xl border silk-border bg-velvet/70 p-8 text-center text-sm text-muted-rose">
                  No photos or videos have been added to this profile yet.
                </div>
              )}
            </section>

            <section className="my-12 grid gap-5 md:grid-cols-2">
              {muse.boundaries && muse.boundaries.length > 0 && (
                <div className="rounded-2xl border silk-border glass-boudoir p-6">
                  <p className="text-[11px] uppercase tracking-[0.2em] text-champagne">Boundaries & etiquette</p>
                  <ul className="mt-4 space-y-2 text-sm text-muted-rose">
                    {muse.boundaries.map((boundary) => <li key={boundary}>· {boundary}</li>)}
                  </ul>
                </div>
              )}
              <div className="rounded-2xl border silk-border glass-boudoir p-6">
                <p className="text-[11px] uppercase tracking-[0.2em] text-champagne">Hourly rate</p>
                <p className="mt-3 font-serif text-3xl text-blush">
                  ${typeof muse.hourlyRate === "number" && muse.hourlyRate > 0 ? muse.hourlyRate : DEFAULT_HOURLY_RATE}
                  <span className="text-lg text-muted-rose"> / hour</span>
                </p>
              </div>
            </section>
          </>
        )}
      </div>
    </main>
  );
}
