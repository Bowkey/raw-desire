export type SessionCategory =
  | "All Muses"
  | "Live Tonight"
  | "Intimate Video"
  | "Velvet & Roleplay"
  | "GFE & Companionship"
  | "Dominant & Fetish";

export type MoodTheme =
  | "crimson-silk"
  | "midnight-plum"
  | "champagne-noir"
  | "scarlet-velvet"
  | "obsidian-ember"
  | "rose-bordeaux";

export const DEFAULT_HOURLY_RATE = 50;

export interface ModelProfile {
  id: string;
  name: string;
  age?: number;
  nationality?: string;
  monogram: string;
  tagline: string;
  city: string;
  timezone: string;
  status: "Available Now" | "Tonight 22:00" | "By Invitation";
  isLive: boolean;
  rating: number;
  sessionsCompleted: number;
  baseRate30Min: number;
  hourlyRate: number;
  overnightPrice?: number;
  categories: Exclude<SessionCategory, "All Muses">[];
  tags: string[];
  languages: string[];
  bio: string;
  signatureMood: string;
  boundaries: string;
  theme: MoodTheme;
  slots: string[];
  profileImage?: string;
  caste?: string;
  gender?: string;
}

export const CATEGORIES: SessionCategory[] = [
  "All Muses",
  "Live Tonight",
  "Intimate Video",
  "Velvet & Roleplay",
  "GFE & Companionship",
  "Dominant & Fetish",
];

// export const MODELS: ModelProfile[] = [
//   {
//     id: "serena-vance",
//     name: "Serena Vance",
//     monogram: "SV",
//     tagline: "Slow-burn intimacy, candlelit conversation & unhurried presence.",
//     city: "Paris • London",
//     timezone: "GMT+1",
//     status: "Available Now",
//     isLive: true,
//     rating: 4.98,
//     sessionsCompleted: 412,
//     baseRate30Min: 190,
//     hourlyRate: 340,
//     categories: ["Live Tonight", "Intimate Video", "GFE & Companionship"],
//     tags: ["Sensual GFE", "4K Private Room", "Lingerie Styling"],
//     languages: ["English", "French"],
//     bio: "Former editorial muse specializing in unhurried, deeply personal 1-on-1 sessions. Expect warm eye contact, velvet aesthetics, and bespoke wardrobe curation.",
//     signatureMood: "Red silk, dim amber lighting & slow jazz",
//     boundaries: "Clients must be 21+. Respectful, consensual boundaries at all times.",
//     theme: "crimson-silk",
//     slots: ["Now (Instant Room)", "22:30", "23:45", "01:00"],
//   },
//   {
//     id: "elena-moreau",
//     name: "Elena Moreau",
//     monogram: "EM",
//     tagline: "Sharp wit, commanding poise & tailored dominant roleplay.",
//     city: "Milan • Berlin",
//     timezone: "CET",
//     status: "Available Now",
//     isLive: true,
//     rating: 4.99,
//     sessionsCompleted: 538,
//     baseRate30Min: 220,
//     hourlyRate: 390,
//     categories: ["Live Tonight", "Velvet & Roleplay", "Dominant & Fetish"],
//     tags: ["Soft Domination", "Bespoke Script", "Heels & Latex"],
//     languages: ["English", "Italian", "German"],
//     bio: "Architectural elegance meets unmistakable authority. Elena crafts structured, consensual power-exchange sessions built around your unspoken curiosity.",
//     signatureMood: "Obsidian leather, warm espresso & crisp command",
//     boundaries: "Pre-session boundary check required; strict safe-word protocol.",
//     theme: "obsidian-ember",
//     slots: ["Now (Instant Room)", "23:00", "00:15", "02:00"],
//   },
//   {
//     id: "camille-noir",
//     name: "Camille Noir",
//     monogram: "CN",
//     tagline: "After-hours whispers, teasing strip-tease & intoxicating poise.",
//     city: "New York • Montreal",
//     timezone: "EST",
//     status: "Available Now",
//     isLive: true,
//     rating: 4.96,
//     sessionsCompleted: 289,
//     baseRate30Min: 175,
//     hourlyRate: 310,
//     categories: ["Live Tonight", "Intimate Video", "Velvet & Roleplay"],
//     tags: ["Binaural Whisper", "Interactive Show", "After-Hours"],
//     languages: ["English", "French"],
//     bio: "Known for hypnotic pacing and studio-grade binaural audio. Every private room is lit like a midnight cinema scene tailored to your mood.",
//     signatureMood: "Deep plum velvet & binaural close-mic intimacy",
//     boundaries: "Zero screenshots or external recording; mutual privacy enforced.",
//     theme: "midnight-plum",
//     slots: ["Now (Instant Room)", "22:00", "23:30", "01:30"],
//   },
//   {
//     id: "aria-vex",
//     name: "Aria Vex",
//     monogram: "AV",
//     tagline: "Unapologetically bold, playful heat & custom fantasy direction.",
//     city: "Los Angeles • Miami",
//     timezone: "PST",
//     status: "Tonight 22:00",
//     isLive: false,
//     rating: 4.97,
//     sessionsCompleted: 364,
//     baseRate30Min: 210,
//     hourlyRate: 375,
//     categories: ["Intimate Video", "Velvet & Roleplay", "Dominant & Fetish"],
//     tags: ["Custom Fantasy", "Switch / Playful", "Private Cam"],
//     languages: ["English", "Spanish"],
//     bio: "Magnetic energy without the rush. Whether you want spontaneous chemistry or a rehearsed fantasy scenario, Aria brings cinema-level presence.",
//     signatureMood: "Scarlet neon glow & champagne after midnight",
//     boundaries: "Custom requests confirmed 30 minutes prior to room unlock.",
//     theme: "scarlet-velvet",
//     slots: ["22:00", "23:15", "00:30", "02:15"],
//   },
//   {
//     id: "nadia-k",
//     name: "Nadia K.",
//     monogram: "NK",
//     tagline: "Champagne warmth, intimate storytelling & private evening company.",
//     city: "Dubai • Geneva",
//     timezone: "GST",
//     status: "By Invitation",
//     isLive: false,
//     rating: 5.0,
//     sessionsCompleted: 194,
//     baseRate30Min: 260,
//     hourlyRate: 460,
//     categories: ["GFE & Companionship", "Intimate Video"],
//     tags: ["VIP Companion", "Evening Dinner", "Discreet Travel"],
//     languages: ["English", "Russian", "Arabic"],
//     bio: "Curated for discerning guests who value effortless grace, confidentiality, and high-touch companionship both online and in select private suites.",
//     signatureMood: "Gold-lit penthouse & silk eveningwear",
//     boundaries: "Verified VIP profile or concierge referral preferred.",
//     theme: "champagne-noir",
//     slots: ["21:30", "23:00", "Tomorrow 20:00", "Tomorrow 22:30"],
//   },
//   {
//     id: "chloe-sterling",
//     name: "Chloe Sterling",
//     monogram: "CS",
//     tagline: "Tender seduction, playful teasing & unfiltered closeness.",
//     city: "Toronto • Chicago",
//     timezone: "EST",
//     status: "Available Now",
//     isLive: true,
//     rating: 4.95,
//     sessionsCompleted: 318,
//     baseRate30Min: 165,
//     hourlyRate: 295,
//     categories: ["Live Tonight", "Intimate Video", "GFE & Companionship"],
//     tags: ["Warm GFE", "Toy Control", "Late Night"],
//     languages: ["English"],
//     bio: "Effortlessly captivating with a warm laugh and an eye for detail. Ideal for late-night decompression and genuine one-on-one chemistry.",
//     signatureMood: "Rose bordeaux sheets & candlelight",
//     boundaries: "Kindness and discretion first; custom outfits available on request.",
//     theme: "rose-bordeaux",
//     slots: ["Now (Instant Room)", "22:15", "23:45", "01:15"],
//   },
// ];

export const SESSION_FORMATS = [
  {
    id: "encrypted-video",
    label: "One-on-one Session",
    subtitle: "Choose an available appointment format",
    surcharge: 0,
  },
  {
    id: "binaural-audio",
    label: "Audio Session Request",
    subtitle: "Request an audio format if available",
    surcharge: -35,
  },
  {
    id: "bespoke-fantasy",
    label: "Bespoke Session Request",
    subtitle: "Share preferences and boundaries",
    surcharge: 65,
  },
] as const;

export const DURATIONS = [
  { minutes: 30, label: "30 Min", multiplier: 1 },
  { minutes: 60, label: "60 Min", multiplier: 1.78 },
  { minutes: 90, label: "90 Min", multiplier: 2.5 },
  { minutes: 180, label: "Extended VIP (3h)", multiplier: 4.4 },
] as const;

export const FAQS = [
  {
    q: "How does billing appear on my bank or card statement?",
    a: "Card checkout is handled by CCBill. The statement descriptor is determined by CCBill and your card issuer, so Raw Desire cannot guarantee how it will appear. Bitcoin payments are public blockchain transactions.",
  },
  {
    q: "What information is stored with a booking?",
    a: "Your booking record includes the selected muse, meeting date and time, booking details, contact information and meeting address you provide, plus payment status and any submitted Bitcoin transaction ID. Administrators can access these details to manage bookings and payments.",
  },
  {
    q: "How is the 21+ requirement checked?",
    a: "New clients enter a date of birth that meets the 21+ requirement and confirm their age at the site notice. These are self-declarations, not independent identity or government-ID verification.",
  },
  {
    q: "Can I ask for a refund?",
    a: "Yes. Every client may submit a refund request any time before their scheduled meeting begins. Use the Request refund button in Dashboard → Bookings or contact support. An administrator reviews requests; submitting one does not automatically send funds.",
  },
  {
    q: "Can I share preferences for a booking?",
    a: "You can add notes in the booking form. Muses may review them and confirm what they are comfortable providing; a request is not guaranteed until agreed.",
  },
];
