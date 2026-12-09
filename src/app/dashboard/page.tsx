"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { COUNTRIES } from "@/data/countries";
import { BookingModal } from "@/components/BookingModal";
import {
  clearSession,
  getSession,
  mapMuseToModel,
  queryPublishedMuses,
  saveSession,
  setDocument,
  type AppUser,
  type MuseRecord,
} from "@/lib/firebase";
import type { ModelProfile } from "@/data/models";

export default function DashboardPage() {
  const router = useRouter();
  const [user, setUser] = useState<AppUser | null>(null);
  const [muses, setMuses] = useState<MuseRecord[]>([]);
  const [search, setSearch] = useState("");
  const [genderFilter, setGenderFilter] = useState("all");
  const [bookingModel, setBookingModel] = useState<ModelProfile | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    async function load() {
      try {
        const session = await getSession();
        if (!session) {
          router.replace("/auth");
          return;
        }
        if (session.role === "admin") {
          router.replace("/admin");
          return;
        }
        if (session.status !== "active") {
          clearSession();
          router.replace("/auth");
          return;
        }
        const publicMuses = await queryPublishedMuses(session, 1000);
        if (active) {
          setUser(session);
          setMuses(publicMuses);
        }
      } catch (caught) {
        if (active) setError(caught instanceof Error ? caught.message : "Unable to load your dashboard.");
      } finally {
        if (active) setLoading(false);
      }
    }
    void load();
    return () => { active = false; };
  }, [router]);

  const filteredMuses = useMemo(() => {
    const term = search.trim().toLocaleLowerCase();
    return muses.filter((muse) => {
      if (genderFilter !== "all" && muse.gender?.toLowerCase() !== genderFilter) return false;
      return !term || muse.fullname.toLocaleLowerCase().includes(term) || muse.caste?.toLocaleLowerCase().includes(term);
    });
  }, [genderFilter, muses, search]);

  async function updateProfile(changes: Record<string, unknown>) {
    if (!user) return;
    setError("");
    try {
      await setDocument("users", user.uid, changes, user);
      const updated = { ...user, ...changes } as AppUser;
      setUser(updated);
      saveSession(updated);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Unable to update your profile.");
    }
  }

  async function toggleFavorite(museId: string) {
    if (!user) return;
    const favorites = user.favorites ?? [];
    await updateProfile({
      favorites: favorites.includes(museId)
        ? favorites.filter((id) => id !== museId)
        : [...favorites, museId],
    });
  }

  async function signOut() {
    clearSession();
    router.replace("/");
  }

  if (loading) return <LoadingPage />;
  if (!user) return <LoadingPage message={error || "Redirecting to sign in..."} />;

  return (
    <main className="min-h-screen bg-obsidian px-4 py-8 text-blush sm:px-6">
      <div className="mx-auto max-w-7xl">
        <BookingModal
          key={bookingModel?.id ?? "closed"}
          model={bookingModel}
          onClose={() => setBookingModel(null)}
        />
        <header className="flex flex-wrap items-center justify-between gap-4 border-b silk-border pb-6">
          <div>
            <Link href="/" className="font-serif text-xl tracking-[0.18em] text-champagne">RAW DESIRE</Link>
            <p className="mt-1 text-xs text-muted-rose">Private client dashboard</p>
          </div>
          <button onClick={signOut} className="rounded-full border silk-border px-4 py-2 text-xs uppercase tracking-wider text-muted-rose hover:text-blush">Sign out</button>
        </header>

        <section className="mt-8 grid gap-6 lg:grid-cols-[320px_1fr]">
          <aside className="h-fit rounded-3xl border silk-border glass-boudoir p-6">
            <span className="text-[11px] uppercase tracking-[0.2em] text-champagne">Your profile</span>
            <h1 className="mt-2 font-serif text-3xl">{user.username}</h1>
            <p className="mt-1 break-all text-sm text-muted-rose">{user.email}</p>
            {user.role === "muse" ? (
              <p className="mt-5 rounded-xl border silk-border bg-obsidian/50 p-4 text-sm text-muted-rose">
                Muse account access is managed by the Raw Desire administration team.
              </p>
            ) : (
              <div className="mt-6 space-y-4">
                <ProfileField label="Nationality">
                  <select value={user.nationality ?? ""} onChange={(event) => void updateProfile({ nationality: event.target.value })} className={inputStyle}>
                    {COUNTRIES.map((country) => <option key={country.code} value={country.name}>{country.name}</option>)}
                  </select>
                </ProfileField>
                <ProfileField label="Gender">
                  <select value={user.gender ?? ""} onChange={(event) => void updateProfile({ gender: event.target.value })} className={inputStyle}>
                    <option value="male">Male</option><option value="female">Female</option><option value="non-binary">Non-binary</option>
                  </select>
                </ProfileField>
                <ProfileField label="Sexual orientation">
                  <select value={user.sexualOrientation ?? ""} onChange={(event) => void updateProfile({ sexualOrientation: event.target.value })} className={inputStyle}>
                    <option value="straight">Straight</option><option value="gay">Gay</option><option value="bisexual">Bisexual</option>
                  </select>
                </ProfileField>
                <div className="rounded-xl border silk-border bg-obsidian/50 p-3 text-xs text-muted-rose">
                  Date of birth: <span className="text-blush">{user.dob}</span>
                </div>
                <button
                  type="button"
                  disabled={Boolean(user.deletionRequested)}
                  onClick={() => void updateProfile({ deletionRequested: true })}
                  className="w-full rounded-full border border-scarlet/40 px-4 py-2.5 text-xs uppercase tracking-wider text-blush disabled:opacity-60"
                >
                  {user.deletionRequested ? "Deletion request pending" : "Request account deletion"}
                </button>
                <p className="text-[11px] leading-relaxed text-muted-rose">
                  Your account will remain active until an administrator reviews your request.
                </p>
              </div>
            )}
          </aside>

          <section>
            <div className="flex flex-wrap items-end justify-between gap-4">
              <div>
                <p className="text-[11px] uppercase tracking-[0.2em] text-champagne">Published roster</p>
                <h2 className="mt-1 font-serif text-4xl">Find your muse</h2>
              </div>
              <div className="flex flex-wrap gap-2">
                <input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search name or caste" aria-label="Search muses by name or caste" className={inputStyle + " min-w-52"} />
                <select value={genderFilter} onChange={(event) => setGenderFilter(event.target.value)} aria-label="Filter muses by gender" className={inputStyle}>
                  <option value="all">All genders</option><option value="male">Male muses</option><option value="female">Female muses</option>
                </select>
              </div>
            </div>
            {error && <p role="alert" className="mt-4 rounded-xl border border-scarlet/40 bg-crimson/20 p-3 text-sm">{error}</p>}
            <div className="mt-6 grid gap-5 md:grid-cols-2 xl:grid-cols-3">
              {filteredMuses.map((muse) => (
                <article key={muse.id} className="overflow-hidden rounded-3xl border silk-border glass-boudoir">
                  <div
                    role="img"
                    aria-label={muse.fullname}
                    className="flex h-56 items-end bg-cover bg-center p-5"
                    style={{ backgroundImage: muse.profileImage ? `linear-gradient(0deg,rgba(7,3,5,.9),transparent),url("${muse.profileImage}")` : "linear-gradient(135deg,#3b0d20,#14060b)" }}
                  >
                    <div><p className="text-xs uppercase tracking-wider text-champagne">{muse.nationality}</p><h3 className="font-serif text-3xl">{muse.fullname}</h3></div>
                  </div>
                  <div className="p-5">
                    <p className="text-sm text-muted-rose">{muse.tagline}</p>
                    <p className="mt-3 text-xs text-champagne">{muse.caste || "Muse"} · ★ {muse.rating ?? "New"}</p>
                    <div className="mt-4 flex items-center justify-between">
                      <span className="font-serif text-xl text-champagne">{muse.bookingPrice ? `$${muse.bookingPrice}` : "Rate on request"}</span>
                      <button onClick={() => void toggleFavorite(muse.id)} className="rounded-full border silk-border px-3 py-2 text-xs text-blush">
                        {(user.favorites ?? []).includes(muse.id) ? "♥ Saved" : "♡ Favourite"}
                      </button>
                    </div>
                    <button
                      type="button"
                      onClick={() => setBookingModel(mapMuseToModel(muse))}
                      className="mt-4 w-full rounded-full bg-crimson px-4 py-2.5 text-center text-xs uppercase tracking-wider text-white"
                    >
                      Request a booking
                    </button>
                  </div>
                </article>
              ))}
              {filteredMuses.length === 0 && <p className="rounded-2xl border silk-border p-8 text-sm text-muted-rose md:col-span-2 xl:col-span-3">No published muses match those filters yet.</p>}
            </div>
          </section>
        </section>
      </div>
    </main>
  );
}

const inputStyle = "rounded-xl border silk-border bg-obsidian/70 px-3 py-2 text-sm text-blush focus:border-champagne/50 focus:outline-none";

function ProfileField({ label, children }: { label: string; children: React.ReactNode }) {
  return <label className="block text-xs uppercase tracking-wider text-muted-rose">{label}<span className="mt-1.5 block">{children}</span></label>;
}

function LoadingPage({ message = "Loading your private dashboard..." }: { message?: string }) {
  return <main className="grid min-h-screen place-items-center bg-obsidian p-6 text-sm text-muted-rose">{message}</main>;
}
