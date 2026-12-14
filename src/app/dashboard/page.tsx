"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { COUNTRIES } from "@/data/countries";
import { BookingModal } from "@/components/BookingModal";
import {
  clearSession,
  getDocument,
  getSession,
  mapMuseToModel,
  queryClientBookings,
  queryPublishedMuses,
  saveSession,
  setDocument,
  type AppUser,
  type BookingRecord,
  type MuseRecord,
} from "@/lib/firebase";
import type { ModelProfile } from "@/data/models";
import { SupportContactLinks, type SupportContactDetails } from "@/components/SupportContactLinks";

const TABS = [
  { id: "overview", label: "Overview" },
  { id: "discover", label: "Discover muses" },
  { id: "favorites", label: "Favourites" },
  { id: "bookings", label: "Bookings" },
  { id: "profile", label: "My profile" },
] as const;

type DashboardTab = (typeof TABS)[number]["id"];

export default function DashboardPage() {
  const router = useRouter();
  const [user, setUser] = useState<AppUser | null>(null);
  const [muses, setMuses] = useState<MuseRecord[]>([]);
  const [bookings, setBookings] = useState<BookingRecord[]>([]);
  const [search, setSearch] = useState("");
  const [genderFilter, setGenderFilter] = useState("all");
  const [activeTab, setActiveTab] = useState<DashboardTab>("overview");
  const [bookingModel, setBookingModel] = useState<ModelProfile | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [supportContacts, setSupportContacts] = useState<SupportContactDetails>({});
  const [supportContactsLoading, setSupportContactsLoading] = useState(true);
  const [supportContactsError, setSupportContactsError] = useState("");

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

        const [publishedMuses, clientBookings] = await Promise.all([
          queryPublishedMuses(session, 1000),
          session.role === "client" ? queryClientBookings(session) : Promise.resolve([]),
        ]);
        if (active) {
          setUser(session);
          setMuses(publishedMuses);
          setBookings(clientBookings.sort((a, b) => b.createdAt.localeCompare(a.createdAt)));
        }
        try {
          const settings = await getDocument<SupportContactDetails>("settings", "platform", session);
          if (active) setSupportContacts(settings ?? {});
        } catch (caught) {
          if (active) {
            setSupportContactsError(caught instanceof Error ? caught.message : "Unable to load support contacts.");
          }
        } finally {
          if (active) setSupportContactsLoading(false);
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
      return !term ||
        muse.fullname.toLocaleLowerCase().includes(term) ||
        muse.caste?.toLocaleLowerCase().includes(term) ||
        muse.tagline?.toLocaleLowerCase().includes(term);
    });
  }, [genderFilter, muses, search]);

  const favoriteMuses = useMemo(
    () => muses.filter((muse) => (user?.favorites ?? []).includes(muse.id)),
    [muses, user?.favorites],
  );

  async function updateProfile(
    changes: Partial<Pick<AppUser, "nationality" | "gender" | "sexualOrientation" | "deletionRequested" | "favorites">>,
  ) {
    if (!user) return;
    setError("");
    try {
      await setDocument("users", user.uid, changes, user);
      const updated = { ...user, ...changes };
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

  function signOut() {
    clearSession();
    router.replace("/");
  }

  if (loading) return <LoadingPage />;
  if (!user) return <LoadingPage message={error || "Redirecting to sign in..."} />;

  const displayName = user.username?.trim() || user.email;

  return (
    <main className="min-h-screen bg-obsidian px-4 py-6 text-blush sm:px-6 sm:py-8">
      <div className="mx-auto max-w-7xl">
        <BookingModal
          key={bookingModel?.id ?? "closed"}
          model={bookingModel}
          onClose={() => setBookingModel(null)}
        />
        <header className="flex flex-wrap items-center justify-between gap-4 border-b silk-border pb-5">
          <div>
            <Link href="/" className="font-serif text-xl tracking-[0.18em] text-champagne">RAW DESIRE</Link>
            <p className="mt-1 text-xs text-muted-rose">Your private lounge</p>
          </div>
          <div className="flex items-center gap-3">
            <span className="hidden text-sm text-muted-rose sm:inline">Welcome, {displayName}</span>
            <button
              type="button"
              onClick={signOut}
              className="rounded-full border silk-border px-4 py-2 text-xs uppercase tracking-wider text-muted-rose transition-colors hover:text-blush"
            >
              Sign out
            </button>
          </div>
        </header>

        <section className="mt-8 overflow-hidden rounded-3xl border silk-border glass-boudoir p-6 sm:p-9">
          <p className="text-[11px] uppercase tracking-[0.24em] text-champagne">A more personal experience</p>
          <div className="mt-3 flex flex-wrap items-end justify-between gap-5">
            <div>
              <h1 className="font-serif text-4xl sm:text-5xl">Your lounge, {displayName}</h1>
              <p className="mt-2 max-w-2xl text-sm leading-relaxed text-muted-rose">
                Discover verified muses, keep the profiles you love close, and manage your private session requests in one discreet place.
              </p>
            </div>
            <Link
              href="/#models"
              className="rounded-full bg-linear-to-r from-crimson to-scarlet px-5 py-3 text-center text-xs font-semibold uppercase tracking-wider text-white"
            >
              Explore the roster
            </Link>
          </div>
        </section>

        <nav className="mt-7 overflow-x-auto border-b silk-border" aria-label="Dashboard sections">
          <div className="flex min-w-max gap-1" role="tablist" aria-label="Dashboard navigation">
            {TABS.map((tab) => (
              <button
                key={tab.id}
                id={`dashboard-tab-${tab.id}`}
                type="button"
                role="tab"
                aria-selected={activeTab === tab.id}
                aria-controls="dashboard-panel"
                onClick={() => setActiveTab(tab.id)}
                className={`border-b-2 px-4 py-3 text-sm transition-colors ${
                  activeTab === tab.id
                    ? "border-champagne text-champagne"
                    : "border-transparent text-muted-rose hover:text-blush"
                }`}
              >
                {tab.label}
                {tab.id === "favorites" && (
                  <span className="ml-2 rounded-full bg-champagne/10 px-2 py-0.5 text-[10px] text-champagne">
                    {favoriteMuses.length}
                  </span>
                )}
              </button>
            ))}
          </div>
        </nav>

        {error && <p role="alert" className="mt-5 rounded-xl border border-scarlet/40 bg-crimson/20 p-3 text-sm">{error}</p>}

        <section
          id="dashboard-panel"
          role="tabpanel"
          aria-labelledby={`dashboard-tab-${activeTab}`}
          className="py-7"
        >
          {activeTab === "overview" && (
            <div className="space-y-7">
              <div className="grid gap-4 sm:grid-cols-3">
                <StatCard label="Published muses" value={muses.length} detail="Ready to discover" />
                <StatCard label="Your favourites" value={favoriteMuses.length} detail="Profiles you have saved" />
                <StatCard label="Session requests" value={bookings.length} detail="Your booking history" />
              </div>
              <div className="grid gap-6 lg:grid-cols-[1.25fr_0.75fr]">
                <section className="rounded-3xl border silk-border glass-boudoir p-6 sm:p-7">
                  <SectionHeading eyebrow="Your collection" title="Favourite muses" />
                  {favoriteMuses.length ? (
                    <div className="mt-5 grid gap-4 sm:grid-cols-2">
                      {favoriteMuses.slice(0, 2).map((muse) => (
                        <MuseCard
                          key={muse.id}
                          muse={muse}
                          isFavorite
                          onToggleFavorite={() => void toggleFavorite(muse.id)}
                          onBook={() => setBookingModel(mapMuseToModel(muse))}
                        />
                      ))}
                    </div>
                  ) : (
                    <EmptyState
                      title="Your shortlist starts here"
                      detail="Save a muse from the roster and their profile will be easy to find here."
                      action="Discover muses"
                      onAction={() => setActiveTab("discover")}
                    />
                  )}
                  {favoriteMuses.length > 2 && (
                    <button type="button" onClick={() => setActiveTab("favorites")} className="mt-5 text-xs text-champagne hover:text-blush">
                      View all {favoriteMuses.length} favourites →
                    </button>
                  )}
                </section>
                <section className="rounded-3xl border silk-border glass-boudoir p-6 sm:p-7">
                  <SectionHeading eyebrow="Latest activity" title="Session requests" />
                  <div className="mt-5 space-y-3">
                    {bookings.slice(0, 3).map((booking) => <BookingRow key={booking.id} booking={booking} />)}
                    {bookings.length === 0 && (
                      <p className="rounded-2xl border silk-border bg-obsidian/50 p-4 text-sm text-muted-rose">
                        Your booking requests will appear here.
                      </p>
                    )}
                  </div>
                  {bookings.length > 3 && (
                    <button type="button" onClick={() => setActiveTab("bookings")} className="mt-5 text-xs text-champagne hover:text-blush">
                      View all requests →
                    </button>
                  )}
                </section>

              </div>
            </div>
          )}

          {activeTab === "discover" && (
            <section>
              <div className="flex flex-wrap items-end justify-between gap-5">
                <SectionHeading eyebrow="The published roster" title="Find your muse" />
                <div className="flex w-full flex-col gap-2 sm:w-auto sm:flex-row">
                  <input
                    value={search}
                    onChange={(event) => setSearch(event.target.value)}
                    placeholder="Search name, mood, or caste"
                    aria-label="Search muses by name, mood, or caste"
                    className={inputStyle + " sm:min-w-64"}
                  />
                  <select
                    value={genderFilter}
                    onChange={(event) => setGenderFilter(event.target.value)}
                    aria-label="Filter muses by gender"
                    className={inputStyle}
                  >
                    <option value="all">All genders</option>
                    <option value="male">Male muses</option>
                    <option value="female">Female muses</option>
                    <option value="non-binary">Non-binary muses</option>
                  </select>
                </div>
              </div>
              {filteredMuses.length ? (
                <MuseGrid
                  muses={filteredMuses}
                  favorites={user.favorites ?? []}
                  onToggleFavorite={toggleFavorite}
                  onBook={(muse) => setBookingModel(mapMuseToModel(muse))}
                />
              ) : (
                <EmptyState
                  title="No muses match those filters"
                  detail="Try another search or clear the gender filter to see more profiles."
                  action="Clear filters"
                  onAction={() => { setSearch(""); setGenderFilter("all"); }}
                />
              )}
            </section>
          )}

          {activeTab === "favorites" && (
            <section>
              <SectionHeading eyebrow="Your collection" title="Favourite muses" />
              {favoriteMuses.length ? (
                <MuseGrid
                  muses={favoriteMuses}
                  favorites={user.favorites ?? []}
                  onToggleFavorite={toggleFavorite}
                  onBook={(muse) => setBookingModel(mapMuseToModel(muse))}
                />
              ) : (
                <EmptyState
                  title="No favourites saved yet"
                  detail="Browse the roster and tap the heart on a muse profile to save it here."
                  action="Discover muses"
                  onAction={() => setActiveTab("discover")}
                />
              )}
            </section>
          )}

          {activeTab === "bookings" && (
            <section>
              <SectionHeading eyebrow="Your activity" title="Session requests" />
              {bookings.length ? (
                <div className="mt-6 grid gap-3 lg:grid-cols-2">
                  {bookings.map((booking) => <BookingRow key={booking.id} booking={booking} />)}
                </div>
              ) : (
                <EmptyState
                  title="No session requests yet"
                  detail="When you request a private session, its details and status will appear here."
                  action="Discover muses"
                  onAction={() => setActiveTab("discover")}
                />
              )}
            </section>
          )}

          {activeTab === "profile" && (
            <section className="max-w-3xl">
              <SectionHeading eyebrow="Account settings" title="Your profile" />
              <div className="mt-6 rounded-3xl border silk-border glass-boudoir p-6 sm:p-8">
                <div className="grid gap-4 sm:grid-cols-2">
                  <ProfileField label="Username">
                    <p className={readOnlyStyle}>{displayName}</p>
                  </ProfileField>
                  <ProfileField label="Email">
                    <p className={readOnlyStyle + " break-all"}>{user.email}</p>
                  </ProfileField>
                  <ProfileField label="Nationality">
                    <select value={user.nationality ?? ""} onChange={(event) => void updateProfile({ nationality: event.target.value })} className={inputStyle}>
                      <option value="">Select a country</option>
                      {COUNTRIES.map((country) => <option key={country.code} value={country.name}>{country.name}</option>)}
                    </select>
                  </ProfileField>
                  <ProfileField label="Gender">
                    <select value={user.gender ?? ""} onChange={(event) => void updateProfile({ gender: event.target.value })} className={inputStyle}>
                      <option value="male">Male</option>
                      <option value="female">Female</option>
                      <option value="non-binary">Non-binary</option>
                    </select>
                  </ProfileField>
                  <ProfileField label="Sexual orientation">
                    <select value={user.sexualOrientation ?? ""} onChange={(event) => void updateProfile({ sexualOrientation: event.target.value })} className={inputStyle}>
                      <option value="straight">Straight</option>
                      <option value="gay">Gay</option>
                      <option value="bisexual">Bisexual</option>
                    </select>
                  </ProfileField>
                  <ProfileField label="Date of birth">
                    <p className={readOnlyStyle}>{user.dob || "Not provided"}</p>
                  </ProfileField>
                </div>
                <div className="mt-7 border-t silk-border pt-6">
                  <button
                    type="button"
                    disabled={Boolean(user.deletionRequested)}
                    onClick={() => void updateProfile({ deletionRequested: true })}
                    className="rounded-full border border-scarlet/40 px-5 py-2.5 text-xs uppercase tracking-wider text-blush transition-colors hover:bg-crimson/20 disabled:opacity-60"
                  >
                    {user.deletionRequested ? "Deletion request pending" : "Request account deletion"}
                  </button>
                  <p className="mt-3 text-xs leading-relaxed text-muted-rose">
                    Your account will remain active until an administrator reviews your request.
                  </p>
                </div>
              </div>
            </section>
          )}
        </section>

        <section className="mt-8 rounded-3xl border silk-border glass-boudoir p-6 sm:p-7">
          <SectionHeading eyebrow="We're here to help" title="Contact support" />
          {supportContactsLoading ? (
            <p className="mt-4 text-sm text-muted-rose">Loading support contacts...</p>
          ) : supportContactsError ? (
            <p role="status" className="mt-4 text-sm text-muted-rose">{supportContactsError}</p>
          ) : supportContacts.supportEmail || supportContacts.supportTelegram || supportContacts.supportWhatsApp ? (
            <div className="mt-4">
              <SupportContactLinks {...supportContacts} />
            </div>
          ) : (
            <p className="mt-4 text-sm text-muted-rose">Support contact details are not available yet.</p>
          )}
        </section>
      </div>
    </main>
  );
}

function MuseGrid({
  muses,
  favorites,
  onToggleFavorite,
  onBook,
}: {
  muses: MuseRecord[];
  favorites: string[];
  onToggleFavorite: (museId: string) => void;
  onBook: (muse: MuseRecord) => void;
}) {
  return (
    <div className="mt-6 grid gap-5 md:grid-cols-2 xl:grid-cols-3">
      {muses.map((muse) => (
        <MuseCard
          key={muse.id}
          muse={muse}
          isFavorite={favorites.includes(muse.id)}
          onToggleFavorite={() => onToggleFavorite(muse.id)}
          onBook={() => onBook(muse)}
        />
      ))}
    </div>
  );
}

function MuseCard({
  muse,
  isFavorite,
  onToggleFavorite,
  onBook,
}: {
  muse: MuseRecord;
  isFavorite: boolean;
  onToggleFavorite: () => void;
  onBook: () => void;
}) {
  return (
    <article className="overflow-hidden rounded-3xl border silk-border glass-boudoir transition-colors hover:border-champagne/40">
      <Link
        href={`/muses/${encodeURIComponent(muse.id)}`}
        aria-label={`View ${muse.fullname}'s full muse profile`}
        className="group relative flex h-60 items-end bg-cover bg-center p-5"
        style={{
          backgroundImage: muse.profileImage
            ? `linear-gradient(0deg,rgba(7,3,5,.92),rgba(7,3,5,.05)),url("${muse.profileImage}")`
            : "linear-gradient(135deg,#3b0d20,#14060b)",
        }}
      >
        <div>
          <p className="text-xs uppercase tracking-wider text-champagne">{muse.nationality || muse.caste || "Verified muse"}</p>
          <h3 className="font-serif text-3xl text-blush transition-colors group-hover:text-champagne">{muse.fullname}</h3>
          <p className="mt-1 text-xs text-muted-rose">View full profile →</p>
        </div>
      </Link>
      <div className="p-5">
        <p className="min-h-10 text-sm text-muted-rose">{muse.tagline || "Discover this muse's full profile."}</p>
        <p className="mt-3 text-xs text-champagne">{muse.caste || "Muse"} · ★ {muse.rating ?? "New"}</p>
        <div className="mt-4 flex items-center justify-between gap-3">
          <span className="font-serif text-xl text-champagne">
            {muse.bookingPrice ? `$${muse.bookingPrice}` : "Rate on request"}
          </span>
          <button
            type="button"
            aria-pressed={isFavorite}
            onClick={onToggleFavorite}
            className="rounded-full border silk-border px-3 py-2 text-xs text-blush transition-colors hover:border-champagne/50"
          >
            {isFavorite ? "♥ Saved" : "♡ Favourite"}
          </button>
        </div>
        <button
          type="button"
          onClick={onBook}
          className="mt-4 w-full rounded-full bg-crimson px-4 py-2.5 text-center text-xs uppercase tracking-wider text-white transition-colors hover:bg-scarlet"
        >
          Request a booking
        </button>
      </div>
    </article>
  );
}

function BookingRow({ booking }: { booking: BookingRecord }) {
  return (
    <article className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border silk-border bg-obsidian/55 p-4">
      <div>
        <p className="font-serif text-xl text-blush">{booking.museName}</p>
        <p className="mt-1 text-xs text-muted-rose">
          Meeting: {booking.meetingDate || "Date pending"} · {booking.bookingType === "overnight" ? "Overnight" : `${booking.durationMinutes} min`} · {booking.slot}
        </p>
        {(booking.contactPhone || booking.contactEmail) && <p className="mt-1 text-xs text-muted-rose">Contact: {[booking.contactPhone, booking.contactEmail].filter(Boolean).join(" · ")}</p>}
        {booking.hotelAddress && <p className="mt-1 break-words text-xs text-muted-rose">Hotel / meeting address: {booking.hotelAddress}</p>}
        <p className="mt-1 text-[11px] text-muted-rose">
          Payment: {booking.paymentMethod || "—"} · {booking.paymentStatus || "—"}
          {booking.paymentMethod === "bitcoin" && booking.bitcoinTxId ? ` · TXID ${booking.bitcoinTxId}` : ""}
        </p>
      </div>
      <div className="text-right">
        <p className="text-sm text-champagne">${booking.estimatedTotal} USD</p>
        <span className="mt-1 inline-flex rounded-full border border-champagne/25 bg-champagne/10 px-2.5 py-1 text-[10px] uppercase tracking-wider text-champagne">
          {booking.status}
        </span>
      </div>
    </article>
  );
}

function StatCard({ label, value, detail }: { label: string; value: number; detail: string }) {
  return (
    <div className="rounded-2xl border silk-border glass-boudoir p-5">
      <p className="text-xs uppercase tracking-wider text-muted-rose">{label}</p>
      <p className="mt-2 font-serif text-4xl text-champagne">{value}</p>
      <p className="mt-1 text-xs text-muted-rose">{detail}</p>
    </div>
  );
}

function SectionHeading({ eyebrow, title }: { eyebrow: string; title: string }) {
  return (
    <div>
      <p className="text-[11px] uppercase tracking-[0.2em] text-champagne">{eyebrow}</p>
      <h2 className="mt-1 font-serif text-3xl sm:text-4xl">{title}</h2>
    </div>
  );
}

function EmptyState({
  title,
  detail,
  action,
  onAction,
}: {
  title: string;
  detail: string;
  action: string;
  onAction: () => void;
}) {
  return (
    <div className="mt-6 rounded-3xl border silk-border glass-boudoir px-6 py-10 text-center">
      <h3 className="font-serif text-2xl text-blush">{title}</h3>
      <p className="mx-auto mt-2 max-w-md text-sm text-muted-rose">{detail}</p>
      <button
        type="button"
        onClick={onAction}
        className="mt-5 rounded-full border border-champagne/40 px-5 py-2.5 text-xs uppercase tracking-wider text-champagne transition-colors hover:bg-champagne/10"
      >
        {action}
      </button>
    </div>
  );
}

const inputStyle = "w-full rounded-xl border silk-border bg-obsidian/70 px-3.5 py-3 text-sm text-blush focus:border-champagne/50 focus:outline-none";
const readOnlyStyle = "mt-1.5 rounded-xl border silk-border bg-obsidian/50 px-3.5 py-3 text-sm text-blush";

function ProfileField({ label, children }: { label: string; children: React.ReactNode }) {
  return <label className="block text-xs uppercase tracking-wider text-muted-rose">{label}<span className="mt-1.5 block">{children}</span></label>;
}

function LoadingPage({ message = "Loading your private dashboard..." }: { message?: string }) {
  return <main className="grid min-h-screen place-items-center bg-obsidian p-6 text-sm text-muted-rose">{message}</main>;
}
