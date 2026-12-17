import type { MoodTheme } from "@/data/models";

interface ModelPortraitArtProps {
  theme: MoodTheme;
  monogram: string;
  name: string;
  imageUrl?: string;
}

const THEME_STYLES: Record<
  MoodTheme,
  {
    bg: string;
    primaryOrb: string;
    secondaryOrb: string;
    rim: string;
    silhouetteAccent: string;
  }
> = {
  "crimson-silk": {
    bg: "from-[#2d0713] via-[#150409] to-[#080204]",
    primaryOrb: "rgba(225, 29, 72, 0.42)",
    secondaryOrb: "rgba(230, 194, 128, 0.22)",
    rim: "#e11d48",
    silhouetteAccent: "#f43f5e",
  },
  "obsidian-ember": {
    bg: "from-[#23060c] via-[#100407] to-[#050203]",
    primaryOrb: "rgba(185, 28, 60, 0.36)",
    secondaryOrb: "rgba(212, 163, 115, 0.25)",
    rim: "#e6c280",
    silhouetteAccent: "#be123c",
  },
  "midnight-plum": {
    bg: "from-[#250922] via-[#120410] to-[#070206]",
    primaryOrb: "rgba(190, 24, 93, 0.38)",
    secondaryOrb: "rgba(168, 85, 247, 0.18)",
    rim: "#ec4899",
    silhouetteAccent: "#db2777",
  },
  "scarlet-velvet": {
    bg: "from-[#3a0714] via-[#18040a] to-[#080204]",
    primaryOrb: "rgba(244, 63, 94, 0.44)",
    secondaryOrb: "rgba(251, 191, 36, 0.16)",
    rim: "#fb7185",
    silhouetteAccent: "#e11d48",
  },
  "champagne-noir": {
    bg: "from-[#22160c] via-[#12080a] to-[#060304]",
    primaryOrb: "rgba(230, 194, 128, 0.32)",
    secondaryOrb: "rgba(159, 18, 57, 0.28)",
    rim: "#e6c280",
    silhouetteAccent: "#d4a373",
  },
  "rose-bordeaux": {
    bg: "from-[#300a19] via-[#16050c] to-[#070205]",
    primaryOrb: "rgba(219, 39, 119, 0.36)",
    secondaryOrb: "rgba(244, 114, 182, 0.18)",
    rim: "#f472b6",
    silhouetteAccent: "#be185d",
  },
};

export function ModelPortraitArt({
  theme,
  monogram,
  name,
  imageUrl,
}: ModelPortraitArtProps) {
  const palette = THEME_STYLES[theme];

  return (
    <div
      className={`relative h-full w-full overflow-hidden bg-linear-to-br ${palette.bg}`}
      aria-label={`${name} editorial portrait`}
      style={imageUrl ? {
        backgroundImage: `linear-gradient(0deg, rgba(251,247,245,.94), rgba(251,247,245,.04)), url("${imageUrl}")`,
        backgroundPosition: "center 20%",
        backgroundSize: "cover",
      } : undefined}
    >
      {!imageUrl && <>
      {/* Ambient boudoir lighting */}
      <div
        className="absolute -top-10 -right-10 h-56 w-56 rounded-full blur-3xl transition-transform duration-700 group-hover:scale-110"
        style={{ background: palette.primaryOrb }}
      />
      <div
        className="absolute -bottom-12 -left-8 h-48 w-48 rounded-full blur-3xl"
        style={{ background: palette.secondaryOrb }}
      />

      {/* Editorial fine-art silhouette & silk drape */}
      <svg
        viewBox="0 0 320 400"
        className="absolute inset-0 h-full w-full opacity-90 transition-transform duration-700 group-hover:scale-[1.03]"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
      >
        <defs>
          <linearGradient id={`silk-${monogram}`} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor={palette.rim} stopOpacity="0.45" />
            <stop offset="55%" stopColor={palette.silhouetteAccent} stopOpacity="0.16" />
            <stop offset="100%" stopColor="#070305" stopOpacity="0.9" />
          </linearGradient>
          <radialGradient id={`halo-${monogram}`} cx="50%" cy="32%" r="45%">
            <stop offset="0%" stopColor="#e6c280" stopOpacity="0.28" />
            <stop offset="100%" stopColor="#070305" stopOpacity="0" />
          </radialGradient>
        </defs>

        <circle cx="160" cy="135" r="125" fill={`url(#halo-${monogram})`} />

        {/* Flowing silk ribbon backdrop */}
        <path
          d="M-20 290 C 65 210, 130 340, 215 245 C 265 190, 310 215, 345 170 L345 415 L-20 415 Z"
          fill={`url(#silk-${monogram})`}
        />
        <path
          d="M-15 335 C 75 265, 145 365, 235 280 C 285 235, 315 255, 345 225"
          stroke={palette.rim}
          strokeOpacity="0.35"
          strokeWidth="1.2"
        />

        {/* Minimalist fashion editorial silhouette */}
        <ellipse
          cx="160"
          cy="118"
          rx="32"
          ry="40"
          fill="#0d0408"
          stroke={palette.rim}
          strokeOpacity="0.42"
          strokeWidth="1"
        />
        <path
          d="M144 154 C144 168, 138 176, 118 188 C92 204, 84 238, 88 286 C92 330, 102 365, 106 405 L214 405 C218 365, 228 330, 232 286 C236 238, 228 204, 202 188 C182 176, 176 168, 176 154"
          fill="#0b0307"
          stroke={palette.rim}
          strokeOpacity="0.45"
          strokeWidth="1.1"
        />

        {/* Delicate collarbone / couture neckline highlight */}
        <path
          d="M126 196 Q160 222 194 196"
          stroke="#e6c280"
          strokeOpacity="0.48"
          strokeWidth="1"
        />
      </svg>
      </>}

      {/* Monogram watermark */}
      <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
        <span className="font-serif italic text-6xl tracking-widest text-champagne/15 select-none">
          {monogram}
        </span>
      </div>

      {/* Subtle vignette */}
      <div className="absolute inset-0 bg-linear-to-t from-obsidian via-transparent to-obsidian/30" />
    </div>
  );
}
