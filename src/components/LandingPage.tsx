"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  CATEGORIES,
  FAQS,
  MODELS,
  type ModelProfile,
  type SessionCategory,
} from "@/data/models";
import { useAgeVerification } from "./AgeVerificationProvider";
import { BookingModal } from "./BookingModal";
import { ModelPortraitArt } from "./ModelPortraitArt";
import { Navbar } from "./Navbar";
import { SupportContactLinks, type SupportContactDetails } from "./SupportContactLinks";
import {
  getDocument,
  getSession,
  isFirebaseConfigured,
  mapMuseToModel,
  queryActiveAnnouncements,
  queryPublishedMuses,
} from "@/lib/firebase";

interface LandingPageProps {
  currentYear: number;
}

export function LandingPage({ currentYear }: LandingPageProps) {
  const router = useRouter();
  const requestAgeVerification = useAgeVerification();
  const [selectedCategory, setSelectedCategory] =
    useState<SessionCategory>("All Muses");
  const [liveOnly, setLiveOnly] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [bookingModel, setBookingModel] = useState<ModelProfile | null>(null);
  const [vipAnnual, setVipAnnual] = useState(true);
  const [vipJoined, setVipJoined] = useState<string | null>(null);
  const [openFaqIndex, setOpenFaqIndex] = useState<number | null>(0);
  const [models, setModels] = useState<ModelProfile[]>(() =>
    isFirebaseConfigured ? [] : MODELS,
  );
  const [rosterError, setRosterError] = useState("");
  const [platformNotice, setPlatformNotice] = useState("");
  const [maintenanceMode, setMaintenanceMode] = useState(false);
  const [supportContacts, setSupportContacts] = useState<SupportContactDetails>({});

  useEffect(() => {
    if (!isFirebaseConfigured) return;
    let active = true;
    Promise.all([
      queryPublishedMuses(null),
      queryActiveAnnouncements(null),
      getDocument<SupportContactDetails & { announcement?: string; maintenanceMode?: boolean }>("settings", "platform", null),
    ])
      .then(([publishedMuses, announcements, settings]) => {
        if (!active) return;
        setModels(publishedMuses.map(mapMuseToModel));
        setPlatformNotice(settings?.announcement || announcements[0]?.body || "");
        setMaintenanceMode(settings?.maintenanceMode ?? false);
        setSupportContacts({
          supportEmail: settings?.supportEmail,
          supportTelegram: settings?.supportTelegram,
          supportWhatsApp: settings?.supportWhatsApp,
        });
      })
      .catch((error: unknown) => {
        if (active) setRosterError(error instanceof Error ? error.message : "Unable to load the muse roster.");
      });
    return () => { active = false; };
  }, []);

  const liveModels = useMemo(() => models.filter((m) => m.isLive), [models]);
  const featuredModel = models[0] ?? null;

  const filteredModels = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return models.filter((model) => {
      if (liveOnly && !model.isLive) return false;
      if (
        selectedCategory !== "All Muses" &&
        !model.categories.includes(selectedCategory)
      ) {
        return false;
      }
      if (!q) return true;
      return (
        model.name.toLowerCase().includes(q) ||
        model.tagline.toLowerCase().includes(q) ||
        model.city.toLowerCase().includes(q) ||
        model.tags.some((t) => t.toLowerCase().includes(q))
      );
    });
  }, [models, selectedCategory, liveOnly, searchQuery]);

  function requestBooking(model: ModelProfile) {
    if (maintenanceMode) {
      setRosterError("Booking requests are temporarily unavailable during maintenance.");
      return;
    }
    void getSession()
      .then((user) => {
        if (!user || user.role !== "client" || user.status !== "active") {
          router.push("/auth");
          return;
        }
        setBookingModel(model);
      })
      .catch((error: unknown) => {
        setRosterError(error instanceof Error ? error.message : "Unable to verify your account.");
      });
  }

  function quickBook() {
    if (featuredModel) requestBooking(featuredModel);
    else router.push("/auth");
  }

  return (
    <div id="top" className="relative min-h-screen bg-obsidian text-blush">
      {/* Ambient background glow */}
      <div className="pointer-events-none fixed inset-0 velvet-glow" />

      <BookingModal
        key={bookingModel?.id ?? "closed"}
        model={bookingModel}
        onClose={() => setBookingModel(null)}
      />

      <Navbar
        liveCount={liveModels.length}
        onQuickBook={quickBook}
      />

      <main className="relative z-10">
        {(platformNotice || maintenanceMode) && (
          <div role="status" className="mx-auto mt-28 max-w-7xl px-4 sm:px-6">
            <div className="rounded-2xl border border-champagne/30 bg-oxblood/80 px-5 py-3 text-sm text-champagne">
              {maintenanceMode ? "The platform is currently in maintenance mode." : platformNotice}
            </div>
          </div>
        )}
        {/* HERO SECTION */}
        <section className="relative pt-32 pb-20 sm:pt-40 sm:pb-28 px-4 sm:px-6 overflow-hidden">
          {/* Decorative glowing orbs */}
          <div className="pointer-events-none absolute top-24 left-1/4 h-72 w-72 rounded-full bg-crimson/20 blur-[120px] animate-pulse-slow" />
          <div className="pointer-events-none absolute bottom-10 right-1/5 h-80 w-80 rounded-full bg-champagne/10 blur-[130px]" />

          <div className="mx-auto max-w-7xl grid grid-cols-1 lg:grid-cols-12 gap-12 items-center">
            <div className="lg:col-span-7 space-y-7">
              <div className="inline-flex items-center gap-2.5 rounded-full border border-champagne/30 bg-oxblood/60 px-4 py-1.5 text-[11px] uppercase tracking-[0.26em] text-champagne">
                <span className="h-1.5 w-1.5 rounded-full bg-scarlet" />
                Private Invitation • 21+ Verified Sanctuary
              </div>

              <h1 className="font-serif text-5xl sm:text-6xl lg:text-7xl leading-[1.03] tracking-tight text-blush">
                Unfiltered{" "}
                <span className="italic text-champagne">Intimacy,</span>
                <br />
                Tailored to Your{" "}
                <span className="italic bg-linear-to-r from-scarlet via-rose-400 to-champagne bg-clip-text text-transparent">
                  Desire.
                </span>
              </h1>

              <p className="max-w-xl text-base sm:text-lg leading-relaxed text-muted-rose">
                Step behind the velvet curtain. Book verified models for
                encrypted 1-on-1 video rooms, candlelit audio sessions, and
                bespoke after-hours companionship—crafted around absolute
                discretion.
              </p>

              <div className="flex flex-wrap items-center gap-4 pt-1">
                <a
                  href="#models"
                  className="rounded-full bg-linear-to-r from-crimson via-scarlet to-rose-700 px-8 py-3.5 text-xs font-semibold uppercase tracking-[0.2em] text-white shadow-[0_0_32px_rgba(225,29,72,0.5)] hover:shadow-[0_0_44px_rgba(225,29,72,0.75)] transition-all"
                >
                  Explore Verified Muses
                </a>
                <a
                  href="#experiences"
                  className="rounded-full border silk-border bg-velvet/70 px-7 py-3.5 text-xs font-medium uppercase tracking-[0.18em] text-champagne hover:border-champagne/50 hover:bg-oxblood/60 transition-all"
                >
                  How Private Rooms Work
                </a>
              </div>

              {/* Trust Pillars */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 pt-6 border-t silk-border">
                {[
                  { value: "100%", label: "ID-Verified Muses" },
                  { value: "Zero", label: "Session Recordings" },
                  { value: "256-Bit", label: "Encrypted Rooms" },
                  { value: "Discreet", label: "Neutral Billing" },
                ].map((stat) => (
                  <div key={stat.label}>
                    <div className="font-serif text-2xl text-champagne">
                      {stat.value}
                    </div>
                    <div className="text-xs text-muted-rose mt-0.5">
                      {stat.label}
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Featured Spotlight Card */}
            {featuredModel && <div className="lg:col-span-5">
              <div className="group relative rounded-3xl border silk-border glass-boudoir p-3 shadow-[0_30px_90px_rgba(0,0,0,0.85)]">
                <div className="relative h-107.5 sm:h-117.5 w-full rounded-2xl overflow-hidden">
                  <Link
                    href={`/muses/${encodeURIComponent(featuredModel.id)}`}
                    aria-label={`View ${featuredModel.name}'s full muse profile`}
                    className="absolute inset-0"
                  >
                    <ModelPortraitArt
                      theme={featuredModel.theme}
                      monogram={featuredModel.monogram}
                      name={featuredModel.name}
                      imageUrl={featuredModel.profileImage}
                    />
                  </Link>

                  <div className="absolute top-4 left-4 right-4 flex items-center justify-between">
                    <span className="inline-flex items-center gap-2 rounded-full border border-scarlet/40 bg-obsidian/80 backdrop-blur-md px-3.5 py-1 text-[11px] uppercase tracking-[0.18em] text-blush">
                      <span className="h-2 w-2 rounded-full bg-scarlet animate-pulse" />
                      Spotlight Tonight
                    </span>
                    <span className="rounded-full border silk-border bg-obsidian/75 backdrop-blur-md px-3 py-1 text-xs font-mono text-champagne">
                      ★ {featuredModel.rating.toFixed(2)}
                    </span>
                  </div>

                  <div className="absolute inset-x-0 bottom-0 p-6 bg-linear-to-t from-obsidian via-obsidian/85 to-transparent">
                    <div className="text-[11px] uppercase tracking-[0.22em] text-champagne">
                      {featuredModel.city} • Instant Room Open
                    </div>
                    <h2 className="mt-1 font-serif text-3xl text-blush">
                      <Link
                        href={`/muses/${encodeURIComponent(featuredModel.id)}`}
                        className="hover:text-champagne transition-colors"
                      >
                        {featuredModel.name}
                      </Link>
                    </h2>
                    <p className="mt-1.5 text-xs text-muted-rose line-clamp-2">
                      {featuredModel.tagline}
                    </p>

                    <div className="mt-4 flex items-center justify-between gap-3">
                      <div>
                        <span className="text-[11px] uppercase tracking-wider text-muted-rose block">
                          Private Session From
                        </span>
                        <span className="font-serif text-2xl text-champagne">
                          ${featuredModel.baseRate30Min}
                        </span>
                        <span className="text-xs text-muted-rose"> / 30 min</span>
                      </div>

                      <button
                        type="button"
                        onClick={() => requestBooking(featuredModel)}
                        className="rounded-full bg-linear-to-r from-crimson to-scarlet px-5 py-2.5 text-xs font-semibold uppercase tracking-widest text-white shadow-[0_0_24px_rgba(225,29,72,0.45)] hover:shadow-[0_0_32px_rgba(225,29,72,0.75)] transition-all cursor-pointer"
                      >
                        Enter Room
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            </div>}
          </div>
        </section>

        {/* CURATED MODEL ROSTER */}
        <section id="models" className="py-20 px-4 sm:px-6 border-t silk-border">
          <div className="mx-auto max-w-7xl">
            <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6 mb-10">
              <div>
                <span className="text-[11px] uppercase tracking-[0.26em] text-champagne">
                  Curated Private Roster
                </span>
                <h2 className="mt-2 font-serif text-4xl sm:text-5xl text-blush">
                  Select Your{" "}
                  <span className="italic text-champagne">Muse</span>
                </h2>
                <p className="mt-2 max-w-xl text-sm text-muted-rose">
                  Every muse sets her own schedule, atmosphere, and boundaries.
                  Select a profile to tailor your private room duration and
                  mood cues.
                </p>
              </div>

              {/* Search & Live Filter */}
              <div className="flex flex-col sm:flex-row gap-3">
                <input
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search mood, city, or muse..."
                  aria-label="Search models by mood, city, or name"
                  className="w-full sm:w-64 rounded-full border silk-border bg-velvet/80 px-4 py-2.5 text-xs text-blush placeholder:text-muted-rose/60 focus:border-champagne/50 focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => setLiveOnly((prev) => !prev)}
                  className={`inline-flex items-center justify-center gap-2 rounded-full border px-4 py-2.5 text-xs uppercase tracking-wider transition-all cursor-pointer ${
                    liveOnly
                      ? "border-scarlet bg-crimson/25 text-blush"
                      : "silk-border bg-velvet/70 text-muted-rose hover:text-blush"
                  }`}
                >
                  <span
                    className={`h-2 w-2 rounded-full ${
                      liveOnly ? "bg-scarlet animate-pulse" : "bg-muted-rose/60"
                    }`}
                  />
                  Available Now
                </button>
              </div>
            </div>

            {/* Category Pills */}
            <div className="flex flex-wrap gap-2.5 mb-10">
              {CATEGORIES.map((category) => {
                const active = selectedCategory === category;
                return (
                  <button
                    key={category}
                    type="button"
                    onClick={() => setSelectedCategory(category)}
                    className={`rounded-full border px-4 py-2 text-xs tracking-wide transition-all cursor-pointer ${
                      active
                        ? "border-champagne bg-champagne/15 text-champagne font-medium"
                        : "silk-border bg-velvet/50 text-muted-rose hover:border-champagne/35 hover:text-blush"
                    }`}
                  >
                    {category}
                  </button>
                );
              })}
            </div>

            {/* Model Grid */}
            {rosterError && <p role="alert" className="mb-5 rounded-xl border border-scarlet/40 bg-crimson/20 p-3 text-sm text-blush">{rosterError}</p>}
            {filteredModels.length === 0 ? (
              <div className="rounded-3xl border silk-border glass-boudoir p-12 text-center">
                <p className="font-serif text-2xl italic text-blush">
                  No muses match that exact filter tonight.
                </p>
                <p className="mt-2 text-sm text-muted-rose">
                  Reset your mood filters to view all verified companions.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setSelectedCategory("All Muses");
                    setLiveOnly(false);
                    setSearchQuery("");
                  }}
                  className="mt-5 rounded-full border border-champagne/40 px-6 py-2 text-xs uppercase tracking-widest text-champagne hover:bg-champagne/10 transition-colors cursor-pointer"
                >
                  Reset Filters
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-7">
                {filteredModels.map((model) => (
                  <article
                    key={model.id}
                    className="group flex flex-col rounded-3xl border silk-border glass-boudoir overflow-hidden transition-all duration-300 hover:border-champagne/45 hover:-translate-y-1 shadow-[0_20px_60px_rgba(0,0,0,0.65)]"
                  >
                    {/* Visual Header */}
                    <div className="relative h-72 w-full overflow-hidden">
                      <Link
                        href={`/muses/${encodeURIComponent(model.id)}`}
                        aria-label={`View ${model.name}'s full muse profile`}
                        className="absolute inset-0"
                      >
                        <ModelPortraitArt
                          theme={model.theme}
                          monogram={model.monogram}
                          name={model.name}
                          imageUrl={model.profileImage}
                        />
                      </Link>

                      <div className="absolute top-4 left-4 right-4 flex items-center justify-between">
                        <span
                          className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-[11px] tracking-wide backdrop-blur-md ${
                            model.isLive
                              ? "border-scarlet/45 bg-obsidian/80 text-blush"
                              : "silk-border bg-obsidian/75 text-champagne"
                          }`}
                        >
                          <span
                            className={`h-1.5 w-1.5 rounded-full ${
                              model.isLive
                                ? "bg-scarlet animate-pulse"
                                : "bg-champagne"
                            }`}
                          />
                          {model.status}
                        </span>

                        <span className="rounded-full border silk-border bg-obsidian/75 backdrop-blur-md px-2.5 py-1 text-[11px] font-mono text-champagne">
                          ★ {model.rating.toFixed(2)} ({model.sessionsCompleted})
                        </span>
                      </div>

                      <div className="absolute inset-x-0 bottom-0 p-5 bg-linear-to-t from-obsidian via-obsidian/70 to-transparent">
                        <div className="text-[11px] uppercase tracking-[0.2em] text-champagne/85">
                          {model.city}
                        </div>
                        <h3 className="mt-0.5 font-serif text-3xl text-blush">
                          <Link
                            href={`/muses/${encodeURIComponent(model.id)}`}
                            className="hover:text-champagne transition-colors"
                          >
                            {model.name}
                          </Link>
                        </h3>
                      </div>
                    </div>

                    {/* Details */}
                    <div className="flex flex-1 flex-col justify-between p-6 pt-4">
                      <div>
                        <p className="text-sm leading-relaxed text-muted-rose">
                          {model.tagline}
                        </p>

                        <div className="mt-4 flex flex-wrap gap-1.5">
                          {model.tags.map((tag) => (
                            <span
                              key={tag}
                              className="rounded-full border border-rose-900/50 bg-oxblood/60 px-2.5 py-1 text-[11px] text-blush/90"
                            >
                              {tag}
                            </span>
                          ))}
                        </div>
                      </div>

                      <div className="mt-6 pt-4 border-t silk-border flex items-center justify-between gap-3">
                        <div>
                          <span className="text-[10px] uppercase tracking-widest text-muted-rose block">
                            From
                          </span>
                          <span className="font-serif text-2xl text-champagne">
                            ${model.baseRate30Min}
                          </span>
                          <span className="text-xs text-muted-rose">
                            {" "}
                            / 30 min
                          </span>
                        </div>

                        <button
                          type="button"
                          onClick={() => requestBooking(model)}
                          className="rounded-full bg-linear-to-r from-crimson to-scarlet px-5 py-2.5 text-xs font-semibold uppercase tracking-wider text-white shadow-[0_0_18px_rgba(225,29,72,0.35)] group-hover:shadow-[0_0_26px_rgba(225,29,72,0.65)] transition-all cursor-pointer"
                        >
                          Book Session
                        </button>
                      </div>
                    </div>
                  </article>
                ))}
              </div>
            )}
            <div className="mt-10 text-center">
              <a href="/auth" className="inline-flex rounded-full border border-champagne/40 px-7 py-3 text-xs font-semibold uppercase tracking-[0.18em] text-champagne transition-colors hover:bg-champagne/10">
                Load more muses · Sign up
              </a>
            </div>
          </div>
        </section>

        {/* PRIVATE EXPERIENCE FORMATS */}
        <section
          id="experiences"
          className="py-20 px-4 sm:px-6 border-t silk-border bg-linear-to-b from-velvet/60 to-obsidian"
        >
          <div className="mx-auto max-w-7xl">
            <div className="text-center max-w-2xl mx-auto mb-14">
              <span className="text-[11px] uppercase tracking-[0.26em] text-champagne">
                Bespoke Encounters
              </span>
              <h2 className="mt-2 font-serif text-4xl sm:text-5xl text-blush">
                Three Ways to{" "}
                <span className="italic text-champagne">Indulge</span>
              </h2>
              <p className="mt-3 text-sm text-muted-rose">
                Every booking unlocks an isolated, watermarked private sanctuary
                designed around your pace and privacy.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              {[
                {
                  number: "01",
                  title: "Encrypted 1-on-1 Video",
                  subtitle: "4K Zero-Latency Private Room",
                  desc: "Face-to-face intimacy with peer-to-peer encryption, dynamic lighting requests, and zero trace left on servers once the room closes.",
                  cta: "Book Video Room",
                },
                {
                  number: "02",
                  title: "Bespoke Fantasy & Roleplay",
                  subtitle: "Curated Script & Wardrobe",
                  desc: "Share your preferred scenario, lingerie palette, or power dynamic before entering. Your muse prepares the atmosphere exclusively for you.",
                  cta: "Customize Scenario",
                },
                {
                  number: "03",
                  title: "Black-Card VIP Concierge",
                  subtitle: "Extended Evenings & Priority",
                  desc: "Direct scheduling for multi-hour private sessions, travel companion introductions, and dedicated white-glove discretion.",
                  cta: "Explore VIP Access",
                },
              ].map((item) => (
                <div
                  key={item.number}
                  className="rounded-3xl border silk-border glass-boudoir p-8 flex flex-col justify-between hover:border-champagne/40 transition-colors"
                >
                  <div>
                    <div className="flex items-center justify-between">
                      <span className="font-mono text-xs text-champagne/80">
                        {item.number}
                      </span>
                      <span className="h-2 w-2 rounded-full bg-crimson" />
                    </div>
                    <h3 className="mt-6 font-serif text-3xl text-blush">
                      {item.title}
                    </h3>
                    <p className="mt-1 text-xs uppercase tracking-widest text-champagne">
                      {item.subtitle}
                    </p>
                    <p className="mt-4 text-sm leading-relaxed text-muted-rose">
                      {item.desc}
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={quickBook}
                    className="mt-8 inline-flex items-center gap-2 text-xs uppercase tracking-[0.2em] text-champagne hover:text-blush transition-colors cursor-pointer"
                  >
                    {item.cta} <span aria-hidden="true">→</span>
                  </button>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* DISCRETION & CONSENT ARCHITECTURE */}
        <section
          id="discretion"
          className="py-20 px-4 sm:px-6 border-t silk-border"
        >
          <div className="mx-auto max-w-7xl grid grid-cols-1 lg:grid-cols-12 gap-12 items-center">
            <div className="lg:col-span-5 space-y-5">
              <span className="text-[11px] uppercase tracking-[0.26em] text-champagne">
                Privacy Architecture
              </span>
              <h2 className="font-serif text-4xl sm:text-5xl text-blush leading-tight">
                Absolute Discretion.{" "}
                <span className="italic text-champagne">Mutual Consent.</span>
              </h2>
              <p className="text-sm leading-relaxed text-muted-rose">
                True intimacy requires effortless trust. Raw Desire is engineered
                from the ground up so guests and muses interact in total
                confidentiality without compromise.
              </p>
              <div className="rounded-2xl border border-crimson/35 bg-oxblood/45 p-5">
                <div className="text-xs uppercase tracking-widest text-champagne">
                  Guaranteed Neutral Statement
                </div>
                <p className="mt-1.5 font-mono text-sm text-blush">
                  RD STUDIO HOLDINGS LTD • LONDON / ZURICH
                </p>
                <p className="mt-1 text-xs text-muted-rose">
                  Appears cleanly on all credit cards and digital wallets.
                </p>
              </div>
            </div>

            <div className="lg:col-span-7 grid grid-cols-1 sm:grid-cols-2 gap-5">
              {[
                {
                  title: "Ephemeral Room Keys",
                  body: "Private links expire automatically after your session. Chat logs and room metadata are purged immediately.",
                },
                {
                  title: "Biometric Muse Verification",
                  body: "Every model undergoes strict 21+ government ID and live liveness verification with transparent consent agreements.",
                },
                {
                  title: "Alias-First Guest Profiles",
                  body: "Enter private rooms under a chosen alias. Your personal identity is never shared inside the lounge.",
                },
                {
                  title: "Protected Escrow Booking",
                  body: "Funds are held securely and released only when your private room opens on schedule with full concierge support.",
                },
              ].map((pillar) => (
                <div
                  key={pillar.title}
                  className="rounded-2xl border silk-border bg-velvet/70 p-6"
                >
                  <h3 className="font-serif text-2xl text-champagne">
                    {pillar.title}
                  </h3>
                  <p className="mt-2 text-sm leading-relaxed text-muted-rose">
                    {pillar.body}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* VIP PASS TIERS */}
        <section
          id="vip"
          className="py-20 px-4 sm:px-6 border-t silk-border bg-linear-to-b from-obsidian via-velvet/50 to-obsidian"
        >
          <div className="mx-auto max-w-5xl">
            <div className="text-center mb-10">
              <span className="text-[11px] uppercase tracking-[0.26em] text-champagne">
                Private Lounge Membership
              </span>
              <h2 className="mt-2 font-serif text-4xl sm:text-5xl text-blush">
                Choose Your{" "}
                <span className="italic text-champagne">Access Level</span>
              </h2>

              <div className="mt-6 inline-flex items-center gap-2 rounded-full border silk-border bg-velvet/80 p-1">
                <button
                  type="button"
                  onClick={() => setVipAnnual(false)}
                  className={`rounded-full px-4 py-1.5 text-xs transition-all cursor-pointer ${
                    !vipAnnual
                      ? "bg-crimson text-white font-medium"
                      : "text-muted-rose hover:text-blush"
                  }`}
                >
                  Monthly
                </button>
                <button
                  type="button"
                  onClick={() => setVipAnnual(true)}
                  className={`rounded-full px-4 py-1.5 text-xs transition-all cursor-pointer ${
                    vipAnnual
                      ? "bg-crimson text-white font-medium"
                      : "text-muted-rose hover:text-blush"
                  }`}
                >
                  Annual (Save 20%)
                </button>
              </div>
            </div>

            {vipJoined && (
              <div className="mb-8 rounded-2xl border border-champagne/40 bg-oxblood/70 px-6 py-4 text-center text-sm text-blush">
                Invitation queued for <span className="text-champagne font-medium">{vipJoined}</span>. Select any muse above to start your first private booking immediately.
              </div>
            )}

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              {/* Tier 1 */}
              <div className="rounded-3xl border silk-border glass-boudoir p-8 flex flex-col justify-between">
                <div>
                  <span className="text-xs uppercase tracking-[0.22em] text-muted-rose">
                    Pay-Per-Session
                  </span>
                  <h3 className="mt-2 font-serif text-3xl text-blush">
                    Velvet Guest
                  </h3>
                  <div className="mt-4 flex items-baseline gap-2">
                    <span className="font-serif text-4xl text-champagne">
                      $0
                    </span>
                    <span className="text-xs text-muted-rose">
                      membership fee
                    </span>
                  </div>
                  <ul className="mt-6 space-y-3 text-sm text-muted-rose">
                    <li>• Instant access to live 1-on-1 private rooms</li>
                    <li>• Encrypted video & binaural audio formats</li>
                    <li>• Neutral billing descriptor on every booking</li>
                    <li>• Custom mood cues prior to session start</li>
                  </ul>
                </div>

                <a
                  href="#models"
                  className="mt-8 block w-full rounded-full border silk-border py-3 text-center text-xs font-medium uppercase tracking-[0.2em] text-champagne hover:border-champagne/50 hover:bg-oxblood/50 transition-all"
                >
                  Browse Muses Free
                </a>
              </div>

              {/* Tier 2 */}
              <div className="relative rounded-3xl border border-champagne/45 bg-linear-to-b from-oxblood/80 via-velvet/95 to-obsidian p-8 flex flex-col justify-between shadow-[0_24px_80px_rgba(185,28,60,0.22)]">
                <span className="absolute -top-3 right-6 rounded-full bg-linear-to-r from-champagne to-amber-200 px-3.5 py-1 text-[10px] font-bold uppercase tracking-[0.2em] text-obsidian">
                  Most Coveted
                </span>

                <div>
                  <span className="text-xs uppercase tracking-[0.22em] text-champagne">
                    Black-Card Concierge
                  </span>
                  <h3 className="mt-2 font-serif text-3xl text-blush">
                    Obsidian VIP
                  </h3>
                  <div className="mt-4 flex items-baseline gap-2">
                    <span className="font-serif text-4xl text-champagne">
                      ${vipAnnual ? "79" : "99"}
                    </span>
                    <span className="text-xs text-muted-rose">/ month</span>
                  </div>
                  <ul className="mt-6 space-y-3 text-sm text-blush/90">
                    <li>• Priority access to invitation-only muses</li>
                    <li>• Complimentary bespoke wardrobe & script prep</li>
                    <li>• 15% preferred rate on 60+ minute sessions</li>
                    <li>• Dedicated 24/7 private concierge & rescheduling</li>
                  </ul>
                </div>

                <button
                  type="button"
                  onClick={() =>
                    setVipJoined(
                      `Obsidian VIP (${vipAnnual ? "Annual" : "Monthly"})`
                    )
                  }
                  className="mt-8 w-full rounded-full bg-linear-to-r from-crimson via-scarlet to-rose-700 py-3 text-xs font-semibold uppercase tracking-[0.2em] text-white shadow-[0_0_26px_rgba(225,29,72,0.45)] hover:shadow-[0_0_36px_rgba(225,29,72,0.7)] transition-all cursor-pointer"
                >
                  Request Obsidian Pass
                </button>
              </div>
            </div>
          </div>
        </section>

        {/* FAQ ACCORDION */}
        <section id="faq" className="py-20 px-4 sm:px-6 border-t silk-border">
          <div className="mx-auto max-w-3xl">
            <div className="text-center mb-12">
              <span className="text-[11px] uppercase tracking-[0.26em] text-champagne">
                Quiet Confidence
              </span>
              <h2 className="mt-2 font-serif text-4xl text-blush">
                Frequently Asked{" "}
                <span className="italic text-champagne">Questions</span>
              </h2>
            </div>

            <div className="space-y-3">
              {FAQS.map((item, idx) => {
                const isOpen = openFaqIndex === idx;
                return (
                  <div
                    key={item.q}
                    className="rounded-2xl border silk-border glass-boudoir overflow-hidden"
                  >
                    <button
                      type="button"
                      onClick={() => setOpenFaqIndex(isOpen ? null : idx)}
                      aria-expanded={isOpen}
                      className="w-full flex items-center justify-between gap-4 px-6 py-5 text-left cursor-pointer"
                    >
                      <span className="font-serif text-xl text-blush">
                        {item.q}
                      </span>
                      <span className="text-champagne font-mono text-lg shrink-0">
                        {isOpen ? "−" : "+"}
                      </span>
                    </button>
                    {isOpen && (
                      <div className="px-6 pb-5 text-sm leading-relaxed text-muted-rose">
                        {item.a}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </section>
      </main>

      {/* FOOTER */}
      <footer className="relative z-10 border-t silk-border bg-obsidian py-12 px-4 sm:px-6">
        <div className="mx-auto max-w-7xl flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
          <div>
            <div className="font-serif text-2xl tracking-[0.18em] text-blush uppercase">
              Raw Desire
            </div>
            <p className="mt-1 text-xs text-muted-rose">
              21+ Consensual Adult Entertainment & Private Model Concierge.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-6 text-xs text-muted-rose">
            <a href="#models" className="hover:text-champagne transition-colors">
              Muses
            </a>
            <a
              href="#discretion"
              className="hover:text-champagne transition-colors"
            >
              Privacy & Billing
            </a>
            <a href="#vip" className="hover:text-champagne transition-colors">
              VIP Concierge
            </a>
            <button
              type="button"
              onClick={requestAgeVerification}
              className="hover:text-champagne transition-colors cursor-pointer"
            >
              21+ Compliance Notice
            </button>
          </div>

          {(supportContacts.supportEmail || supportContacts.supportTelegram || supportContacts.supportWhatsApp) && (
            <div className="space-y-2">
              <p className="text-xs uppercase tracking-wider text-champagne">Contact support</p>
              <SupportContactLinks {...supportContacts} />
            </div>
          )}

          <div className="text-[11px] text-muted-rose/70">
            © {currentYear} RD Studio Holdings Ltd. All muses are
            verified 21+.
          </div>
        </div>
      </footer>
    </div>
  );
}
