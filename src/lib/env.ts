function required(name: string, value: string | undefined): string {
  if (!value) throw new Error(`Missing environment variable ${name}. See .env.example.`);
  return value;
}

// NEXT_PUBLIC_ values must be read with literal property access so Next can inline them.
export const env = {
  supabaseUrl: () => required("NEXT_PUBLIC_SUPABASE_URL", process.env.NEXT_PUBLIC_SUPABASE_URL),
  supabaseKey: () =>
    required("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY", process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY),
  geminiKey: () => required("GEMINI_API_KEY", process.env.GEMINI_API_KEY),
  geminiModel: () => process.env.GEMINI_MODEL || "gemini-helium",
  videoSecret: () => required("VIDEO_FETCH_SECRET", process.env.VIDEO_FETCH_SECRET),
  videoFetcherUrl: () => process.env.VIDEO_FETCHER_URL,
};

/** Emails allowed to sign in, from ALLOWED_EMAILS (comma separated). */
export function isAllowedEmail(email: string | null | undefined): boolean {
  if (!email) return false;
  const allowed = (process.env.ALLOWED_EMAILS ?? "")
    .split(",")
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);
  return allowed.includes(email.trim().toLowerCase());
}
