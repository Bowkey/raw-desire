"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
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
import { LoadingSpinner } from "@/components/LoadingSpinner";
import { canRequestRefund } from "@/lib/refund-policy";
import { getGiftCardBrandLabel } from "@/lib/gift-card";

const TABS = [
  { id: "overview", label: "Overview" },
  { id: "discover", label: "Discover" },
  { id: "favorites", label: "Favourites" },
  { id: "bookings", label: "Bookings" },
  { id: "profile", label: "Profile" },
] as const;

type DashboardTab = (typeof TABS)[number]["id"];
const MUSES_PER_PAGE = 13;

export default function DashboardPage() {
  const router = useRouter();
  const [user, setUser] = useState<AppUser | null>(null);
  const [muses, setMuses] = useState<MuseRecord[]>([]);
  const [bookings, setBookings] = useState<BookingRecord[]>([]);
  const [search, setSearch] = useState("");
  const [genderFilter, setGenderFilter] = useState("all");
  const [musePage, setMusePage] = useState(0);
  const [activeTab, setActiveTab] = useState<DashboardTab>("discover");
  const [menuOpen, setMenuOpen] = useState(false);
  const [bookingModel, setBookingModel] = useState<ModelProfile | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [supportContacts, setSupportContacts] = useState<SupportContactDetails>({});
  const [supportContactsLoading, setSupportContactsLoading] = useState(true);
  const [supportContactsError, setSupportContactsError] = useState("");
  const [refundBusyId, setRefundBusyId] = useState<string | null>(null);
  const [refundNotice, setRefundNotice] = useState("");
  const menuButtonRef = useRef<HTMLButtonElement>(null);
  const firstMenuItemRef = useRef<HTMLButtonElement>(null);
  const discoverSectionRef = useRef<HTMLElement>(null);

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

  useEffect(() => {
    if (!menuOpen) return;

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        menuButtonRef.current?.focus();
        setMenuOpen(false);
      }
    }

    firstMenuItemRef.current?.focus();
    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [menuOpen]);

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

  const totalMusePages = Math.ceil(filteredMuses.length / MUSES_PER_PAGE);
  const visibleMuses = useMemo(
    () => filteredMuses.slice(musePage * MUSES_PER_PAGE, (musePage + 1) * MUSES_PER_PAGE),
    [filteredMuses, musePage],
  );

  const favoriteMuses = useMemo(
    () => muses.filter((muse) => (user?.favorites ?? []).includes(muse.id)),
    [muses, user?.favorites],
  );

  function navigateMusePage(page: number) {
    setMusePage(Math.max(0, Math.min(page, totalMusePages - 1)));
    requestAnimationFrame(() => {
      discoverSectionRef.current?.scrollIntoView({
        behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth",
        block: "start",
      });
    });
  }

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

  async function requestRefund(booking: BookingRecord) {
    if (!user || !window.confirm("Send a refund request for this booking? This records your request but does not automatically cancel the booking or send funds.")) {
      return;
    }

    setError("");
    setRefundNotice("");
    setRefundBusyId(booking.id);
    try {
      const response = await fetch(`/api/bookings/${encodeURIComponent(booking.id)}/refund-request`, {
        method: "POST",
        headers: { Authorization: `Bearer ${user.idToken}` },
      });
      const result = await response.json() as { refundStatus?: string; refundRequestedAt?: string; error?: string };
      if (!response.ok || result.refundStatus !== "requested") {
        throw new Error(result.error ?? "Unable to submit your refund request.");
      }

      const requestedAt = result.refundRequestedAt ?? new Date().toISOString();
      setBookings((current) => current.map((item) => item.id === booking.id
        ? { ...item, refundStatus: "requested", refundRequestedAt: requestedAt }
        : item));
      setRefundNotice("Your request was sent for admin review. Refunds are not sent automatically.");
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Unable to submit your refund request.");
    } finally {
      setRefundBusyId(null);
    }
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
            <Link href="/dashboard" className="font-serif text-xl tracking-[0.18em] text-champagne">RAW DESIRE</Link>
          </div>
          <div className="flex items-center gap-3">
            <span className="hidden text-sm text-muted-rose sm:inline">{displayName}</span>
            <button
              ref={menuButtonRef}
              type="button"
              onClick={() => setMenuOpen((open) => !open)}
              aria-expanded={menuOpen}
              aria-controls="dashboard-menu"
              className="rounded-full border silk-border px-4 py-2 text-sm text-blush transition-colors hover:border-champagne/50"
            >
              Menu
            </button>
            <button
              type="button"
              onClick={signOut}
              className="rounded-full border silk-border px-4 py-2 text-sm text-muted-rose transition-colors hover:text-blush"
            >
              Sign out
            </button>
          </div>
        </header>

        <section className="mt-8 overflow-hidden rounded-3xl border silk-border glass-boudoir p-6 sm:p-8">
          <div className="flex flex-wrap items-center justify-between gap-5">
            <div>
              <h1 className="font-serif text-4xl sm:text-5xl">Welcome, {displayName}</h1>
            </div>
            {/* Browse muses button */}
            {/* <Link
              href="/#models"
              className="rounded-full bg-linear-to-r from-crimson to-scarlet px-5 py-3 text-center text-sm font-semibold text-white"
            >
              Browse muses
            </Link> */}
          </div>
        </section>

        {menuOpen && (
          <button
            type="button"
            aria-label="Close dashboard menu"
            onClick={() => {
              menuButtonRef.current?.focus();
              setMenuOpen(false);
            }}
            className="fixed inset-0 z-40 bg-obsidian/75 backdrop-blur-sm"
          />
        )}
        <aside
          id="dashboard-menu"
          aria-label="Dashboard menu"
          aria-hidden={!menuOpen}
          inert={!menuOpen}
          className={`fixed inset-y-0 right-0 z-50 w-[min(22rem,88vw)] border-l silk-border bg-velvet p-6 shadow-2xl transition-[transform,visibility] duration-300 ease-out ${
            menuOpen ? "visible translate-x-0" : "invisible translate-x-full"
          }`}
        >
          <div className="flex items-center justify-between border-b silk-border pb-5">
            <h2 className="font-serif text-2xl text-blush">Your account</h2>
            <button
              type="button"
              onClick={() => {
                menuButtonRef.current?.focus();
                setMenuOpen(false);
              }}
              className="rounded-full border silk-border px-4 py-2 text-sm text-blush hover:border-champagne/50"
            >
              Close
            </button>
          </div>
          <nav className="mt-5 flex flex-col gap-2" aria-label="Dashboard sections">
            {TABS.map((tab) => (
              <button
                key={tab.id}
                type="button"
                ref={tab.id === TABS[0].id ? firstMenuItemRef : undefined}
                aria-current={activeTab === tab.id ? "page" : undefined}
                onClick={() => {
                  setActiveTab(tab.id);
                  menuButtonRef.current?.focus();
                  setMenuOpen(false);
                }}
                className={`flex items-center justify-between rounded-xl px-4 py-3 text-left text-base transition-colors ${
                  activeTab === tab.id
                    ? "bg-champagne/10 text-champagne"
                    : "text-muted-rose hover:bg-white/5 hover:text-blush"
                }`}
              >
                {tab.label}
                {tab.id === "favorites" && (
                  <span className="ml-2 rounded-full bg-champagne/10 px-2 py-0.5 text-xs text-champagne">
                    {favoriteMuses.length}
                  </span>
                )}
              </button>
            ))}
          </nav>
        </aside>

        {error && <p role="alert" className="mt-5 rounded-xl border border-scarlet/40 bg-crimson/20 p-3 text-sm">{error}</p>}

        <section
          id="dashboard-panel"
          aria-label={`${TABS.find((tab) => tab.id === activeTab)?.label} section`}
          className="py-7"
        >
          {activeTab === "overview" && (
            <div className="space-y-7">
              <div className="grid gap-4 sm:grid-cols-3">
               
                <StatCard label="Favourites" value={favoriteMuses.length} />
                <StatCard label="Bookings" value={bookings.length} />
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
                    <button type="button" onClick={() => setActiveTab("favorites")} className="mt-5 text-sm text-champagne hover:text-blush">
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
                    <button type="button" onClick={() => setActiveTab("bookings")} className="mt-5 text-sm text-champagne hover:text-blush">
                      View all requests →
                    </button>
                  )}
                </section>

              </div>
            </div>
          )}

          {activeTab === "discover" && (
            <section ref={discoverSectionRef} className="scroll-mt-6">
              <div className="flex flex-wrap items-end justify-between gap-5">
                <SectionHeading eyebrow="The published roster" title="Find your muse" />
                <div className="flex w-full flex-col gap-2 sm:w-auto sm:flex-row">
                  <input
                    value={search}
                    onChange={(event) => {
                      setSearch(event.target.value);
                      setMusePage(0);
                    }}
                    placeholder="Search name, mood, or caste"
                    aria-label="Search muses by name, mood, or caste"
                    className={inputStyle + " sm:min-w-64"}
                  />
                  <select
                    value={genderFilter}
                    onChange={(event) => {
                      setGenderFilter(event.target.value);
                      setMusePage(0);
                    }}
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
                <>
                  <div key={musePage} className="muse-page-enter">
                    <MuseGrid
                      muses={visibleMuses}
                      favorites={user.favorites ?? []}
                      onToggleFavorite={toggleFavorite}
                      onBook={(muse) => setBookingModel(mapMuseToModel(muse))}
                    />
                  </div>
                  {totalMusePages > 1 && <div className="mt-6 flex flex-wrap items-center justify-between gap-3">
                    <p className="text-sm text-muted-rose" aria-live="polite">
                      Showing {musePage * MUSES_PER_PAGE + 1}–{Math.min((musePage + 1) * MUSES_PER_PAGE, filteredMuses.length)} of {filteredMuses.length} muses
                    </p>
                    <div className="flex gap-2">
                      <button
                        type="button"
                        disabled={musePage === 0}
                        onClick={() => navigateMusePage(musePage - 1)}
                        className="rounded-full border silk-border px-4 py-2 text-sm text-muted-rose disabled:cursor-not-allowed disabled:opacity-40"
                      >
                        Previous
                      </button>
                      <button
                        type="button"
                        disabled={musePage >= totalMusePages - 1}
                        onClick={() => navigateMusePage(musePage + 1)}
                        className="rounded-full border border-champagne/40 px-4 py-2 text-sm font-semibold text-champagne disabled:cursor-not-allowed disabled:opacity-40"
                      >
                        Next
                      </button>
                    </div>
                  </div>}
                </>
              ) : (
                <EmptyState
                  title="No muses match those filters"
                  detail="Try another search or clear the gender filter to see more profiles."
                  action="Clear filters"
                  onAction={() => { setSearch(""); setGenderFilter("all"); setMusePage(0); }}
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
              <p className="mt-3 text-sm text-muted-rose">
                You can request a refund before your meeting begins. Private sessions without an arranged date remain eligible.{" "}
                <Link href="/#refunds" className="text-champagne underline underline-offset-4 hover:text-blush">
                  Read the refund policy
                </Link>
              </p>
              {refundNotice && <p role="status" className="mt-4 rounded-xl border border-champagne/30 bg-champagne/10 p-3 text-sm text-champagne">{refundNotice}</p>}
              {bookings.length ? (
                <div className="mt-6 grid gap-3 lg:grid-cols-2">
                  {bookings.map((booking) => (
                    <BookingRow
                      key={booking.id}
                      booking={booking}
                      onRequestRefund={() => void requestRefund(booking)}
                      refundBusy={refundBusyId === booking.id}
                    />
                  ))}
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
                      <option value="female">Female</option>
                      <option value="male">Male</option>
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
                    className="rounded-full border border-scarlet/40 px-5 py-2.5 text-sm text-blush transition-colors hover:bg-crimson/20 disabled:opacity-60"
                  >
                    {user.deletionRequested ? "Deletion request pending" : "Request account deletion"}
                  </button>
                  <p className="mt-3 text-sm leading-relaxed text-muted-rose">
                    Your account will remain active until an administrator reviews your request.
                  </p>
                </div>
              </div>
            </section>
          )}
        </section>

        <section className="mt-8 rounded-3xl border silk-border glass-boudoir p-6 sm:p-7">
          <h2 className="font-serif text-2xl text-blush">Support</h2>
          {supportContactsLoading ? (
            <LoadingSpinner label="Loading support contacts..." className="mt-4 text-sm text-muted-rose" />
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
        className="group relative flex h-60 items-end bg-cover p-5"
        style={{
          backgroundImage: muse.profileImage
            ? `linear-gradient(0deg,rgba(251,247,245,.94),rgba(251,247,245,.06)),url("${muse.profileImage}")`
            : "linear-gradient(135deg,#f7eef0,#eedde2)",
          backgroundPosition: "center 20%",
        }}
      >
        <div>
          <p className="text-sm font-bold uppercase tracking-wide text-champagne">
            {muse.nationality || "Nationality not listed"} · Age {muse.age ?? "not listed"}
          </p>
          <h3 className="font-serif text-3xl text-blush transition-colors group-hover:text-champagne">{muse.fullname}</h3>
          <p className="mt-1 text-sm text-muted-rose">View profile →</p>
        </div>
      </Link>
      <div className="p-5">
        <p className="min-h-10 text-sm text-muted-rose">{muse.tagline || "Discover this muse's full profile."}</p>
        <p className="mt-3 text-sm text-champagne">{muse.caste || "Muse"} · ★ {muse.rating ?? "New"}</p>
        <div className="mt-4 flex items-center justify-between gap-3">
          <span className="font-serif text-xl text-champagne">
            {muse.bookingPrice ? `$${muse.bookingPrice}` : "Rate on request"}
          </span>
          <button
            type="button"
            aria-pressed={isFavorite}
            onClick={onToggleFavorite}
            className="rounded-full border silk-border px-3 py-2 text-sm text-blush transition-colors hover:border-champagne/50"
          >
            {isFavorite ? "♥ Saved" : "♡ Favourite"}
          </button>
        </div>
        <button
          type="button"
          onClick={onBook}
          className="mt-4 w-full rounded-full bg-crimson px-4 py-2.5 text-center text-sm text-white transition-colors hover:bg-scarlet"
        >
          Request a booking
        </button>
      </div>
    </article>
  );
}

function BookingRow({
  booking,
  onRequestRefund,
  refundBusy = false,
}: {
  booking: BookingRecord;
  onRequestRefund?: () => void;
  refundBusy?: boolean;
}) {
  return (
    <article className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border silk-border bg-obsidian/55 p-4">
      <div>
        <p className="font-serif text-xl text-blush">{booking.museName}</p>
        <p className="mt-1 text-sm text-muted-rose">
          Meeting: {booking.meetingDate || (booking.bookingType === "session" ? "Date to be arranged" : "Date pending")} · {booking.bookingType === "overnight" ? "Overnight" : `${booking.durationMinutes} min`} · {booking.slot}
        </p>
        {(booking.contactPhone || booking.contactEmail) && <p className="mt-1 text-sm text-muted-rose">Contact: {[booking.contactPhone, booking.contactEmail].filter(Boolean).join(" · ")}</p>}
        {booking.hotelAddress && <p className="mt-1 break-words text-sm text-muted-rose">Meeting address: {booking.hotelAddress}</p>}
        <p className="mt-1 text-sm text-muted-rose">
          Payment: {booking.paymentMethod === "giftcard"
            ? `${getGiftCardBrandLabel(booking.giftCardBrand)} gift card`
            : booking.paymentMethod || "—"} · {booking.paymentStatus || "—"}
          {booking.paymentMethod === "bitcoin" && booking.bitcoinTxId ? ` · TXID ${booking.bitcoinTxId}` : ""}
        </p>
      </div>
      <div className="space-y-2 text-right">
        <p className="text-sm text-champagne">
          ${booking.estimatedTotal} USD booking
          {booking.paymentMethod === "giftcard" && ` · $${booking.paymentAmountDue ?? booking.estimatedTotal} gift card`}
        </p>
        <span className="mt-1 inline-flex rounded-full border border-champagne/25 bg-champagne/10 px-2.5 py-1 text-xs uppercase tracking-wider text-champagne">
          {booking.status}
        </span>
        {booking.refundStatus === "requested" && (
          <p className="text-sm text-champagne">Refund requested</p>
        )}
        {booking.refundStatus === "refunded" && (
          <p className="text-sm text-champagne">Refund sent</p>
        )}
        {booking.refundStatus === "declined" && (
          <p className="text-sm text-muted-rose">Previous request closed</p>
        )}
        {onRequestRefund && booking.refundStatus !== "requested" && booking.refundStatus !== "refunded" && canRequestRefund(booking) && (
          <button
            type="button"
            disabled={refundBusy}
            onClick={onRequestRefund}
            className="rounded-full border border-champagne/40 px-4 py-2 text-sm text-champagne transition-colors hover:bg-champagne/10 disabled:opacity-60"
          >
            {refundBusy ? "Sending..." : "Request refund"}
          </button>
        )}
      </div>
    </article>
  );
}

function StatCard({ label, value }: { label: string; value: number }) {
  return (
    <div className="rounded-2xl border silk-border glass-boudoir p-5">
      <p className="text-sm uppercase tracking-wider text-muted-rose">{label}</p>
      <p className="mt-2 font-serif text-4xl text-champagne">{value}</p>
    </div>
  );
}

function SectionHeading({ eyebrow, title }: { eyebrow: string; title: string }) {
  return (
    <div>
      <p className="text-xs uppercase tracking-[0.2em] text-champagne">{eyebrow}</p>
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
        className="mt-5 rounded-full border border-champagne/40 px-5 py-2.5 text-sm text-champagne transition-colors hover:bg-champagne/10"
      >
        {action}
      </button>
    </div>
  );
}

const inputStyle = "w-full rounded-xl border silk-border bg-obsidian/70 px-3.5 py-3 text-sm text-blush focus:border-champagne/50 focus:outline-none";
const readOnlyStyle = "mt-1.5 rounded-xl border silk-border bg-obsidian/50 px-3.5 py-3 text-sm text-blush";

function ProfileField({ label, children }: { label: string; children: React.ReactNode }) {
  return <label className="block text-sm uppercase tracking-wider text-muted-rose">{label}<span className="mt-1.5 block">{children}</span></label>;
}

function LoadingPage({ message = "Loading your private dashboard..." }: { message?: string }) {
  return <main className="grid min-h-screen place-items-center bg-obsidian p-6 text-sm text-muted-rose">
    <LoadingSpinner label={message} />
  </main>;
}
