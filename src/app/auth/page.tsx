"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { COUNTRIES } from "@/data/countries";
import {
  accountFromAuth,
  getDocument,
  isFirebaseConfigured,
  registerWithEmail,
  saveSession,
  setDocument,
  signInWithEmail,
  type AppUser,
} from "@/lib/firebase";

function isAtLeast21(dob: string) {
  const birthDate = new Date(`${dob}T00:00:00`);
  const cutoff = new Date();
  cutoff.setFullYear(cutoff.getFullYear() - 21);
  return !Number.isNaN(birthDate.getTime()) && birthDate <= cutoff;
}

export default function AuthPage() {
  const router = useRouter();
  const [mode, setMode] = useState<"signin" | "signup">("signup");
  const [username, setUsername] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [dob, setDob] = useState("");
  const [nationality, setNationality] = useState("");
  const [gender, setGender] = useState("");
  const [sexualOrientation, setSexualOrientation] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [maxDob, setMaxDob] = useState("");

  useEffect(() => {
    setMaxDob(new Date().toISOString().slice(0, 10));
  }, []);

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    if (!isFirebaseConfigured) {
      setError("Firebase is not configured. Add the values listed in .env.example to .env.local.");
      return;
    }
    if (mode === "signup" && !isAtLeast21(dob)) {
      setError("You must be at least 21 years old to create an account.");
      return;
    }
    setBusy(true);
    try {
      let user: AppUser;
      if (mode === "signup") {
        const auth = await registerWithEmail(email, password);
        const profile = {
          username: username.trim(),
          email: auth.email,
          dob,
          nationality,
          gender,
          sexualOrientation,
          role: "client" as const,
          status: "active" as const,
          favorites: [] as string[],
          deletionRequested: false,
          createdAt: new Date().toISOString(),
        };
        user = accountFromAuth(auth, profile);
        await setDocument("users", user.uid, profile, user);
      } else {
        const auth = await signInWithEmail(email, password);
        const profile = await getDocument<Partial<AppUser>>("users", auth.localId, {
          ...accountFromAuth(auth),
        });
        if (!profile) {
          setError("This account has no Raw Desire profile. Contact an administrator.");
          return;
        }
        if (profile.status !== "active") {
          setError(profile.status === "suspended"
            ? "This account is suspended. Contact an administrator for assistance."
            : "This account is no longer active.");
          return;
        }
        user = accountFromAuth(auth, profile);
      }
      saveSession(user);
      router.replace(user.role === "admin" ? "/admin" : "/dashboard");
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Unable to authenticate. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="min-h-screen bg-obsidian px-4 py-12 text-blush">
      <div className="mx-auto max-w-xl">
        <Link href="/" className="font-serif text-2xl tracking-[0.18em] text-champagne">
          RAW DESIRE
        </Link>
        <section className="mt-8 rounded-3xl border silk-border glass-boudoir p-6 sm:p-9">
          <p className="text-[11px] uppercase tracking-[0.24em] text-champagne">21+ Private Lounge</p>
          <h1 className="mt-2 font-serif text-4xl">
            {mode === "signup" ? "Create your account" : "Welcome back"}
          </h1>
          <p className="mt-2 text-sm text-muted-rose">
            {mode === "signup"
              ? "Create a client account to save favourites and request private bookings."
              : "Sign in to access your private dashboard."}
          </p>

          {!isFirebaseConfigured && (
            <p role="status" className="mt-5 rounded-xl border border-champagne/30 bg-champagne/10 p-3 text-sm text-champagne">
              Firebase setup is required before accounts can be created or used.
            </p>
          )}
          {error && <p role="alert" className="mt-5 rounded-xl border border-scarlet/40 bg-crimson/20 p-3 text-sm text-blush">{error}</p>}

          <form onSubmit={handleSubmit} className="mt-6 space-y-4">
            {mode === "signup" && (
              <>
                <Field label="Username">
                  <input required autoComplete="username" value={username} onChange={(event) => setUsername(event.target.value)} className={inputStyle} />
                </Field>
                <div className="grid gap-4 sm:grid-cols-2">
                  <Field label="Date of birth (21+)">
                    <input required type="date" max={maxDob} value={dob} onChange={(event) => setDob(event.target.value)} className={inputStyle} />
                  </Field>
                  <Field label="Nationality">
                    <select required value={nationality} onChange={(event) => setNationality(event.target.value)} className={inputStyle}>
                      <option value="">Select a country</option>
                      {COUNTRIES.map((country) => <option key={country.code} value={country.name}>{country.name}</option>)}
                    </select>
                  </Field>
                  <Field label="Gender">
                    <select required value={gender} onChange={(event) => setGender(event.target.value)} className={inputStyle}>
                      <option value="">Select gender</option>
                      <option value="male">Male</option>
                      <option value="female">Female</option>
                      <option value="non-binary">Non-binary</option>
                    </select>
                  </Field>
                  <Field label="Sexual orientation">
                    <select required value={sexualOrientation} onChange={(event) => setSexualOrientation(event.target.value)} className={inputStyle}>
                      <option value="">Select orientation</option>
                      <option value="straight">Straight</option>
                      <option value="gay">Gay</option>
                      <option value="bisexual">Bisexual</option>
                    </select>
                  </Field>
                </div>
              </>
            )}
            <Field label="Email">
              <input required type="email" autoComplete="email" value={email} onChange={(event) => setEmail(event.target.value)} className={inputStyle} />
            </Field>
            <Field label="Password">
              <input required type="password" autoComplete={mode === "signup" ? "new-password" : "current-password"} minLength={6} value={password} onChange={(event) => setPassword(event.target.value)} className={inputStyle} />
            </Field>
            <button disabled={busy} className="w-full rounded-full bg-linear-to-r from-crimson to-scarlet px-6 py-3 text-xs font-semibold uppercase tracking-[0.18em] text-white disabled:cursor-wait disabled:opacity-60">
              {busy ? "Please wait..." : mode === "signup" ? "Create client account" : "Sign in"}
            </button>
          </form>

          <p className="mt-5 text-center text-sm text-muted-rose">
            {mode === "signup" ? "Already registered?" : "New to Raw Desire?"}{" "}
            <button type="button" onClick={() => { setError(""); setMode(mode === "signup" ? "signin" : "signup"); }} className="text-champagne underline underline-offset-4">
              {mode === "signup" ? "Sign in" : "Create an account"}
            </button>
          </p>
        </section>
      </div>
    </main>
  );
}

const inputStyle = "mt-1.5 w-full rounded-xl border silk-border bg-obsidian/80 px-3.5 py-2.5 text-sm text-blush focus:border-champagne/50 focus:outline-none";

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return <label className="block text-xs uppercase tracking-wider text-muted-rose">{label}{children}</label>;
}
