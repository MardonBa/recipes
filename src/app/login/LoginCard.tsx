"use client";

import { useState } from "react";
import { useSearchParams } from "next/navigation";
import { createClient } from "@/lib/supabase/client";

const ERRORS: Record<string, string> = {
  not_allowed: "that google account isn’t on the list. try the other one?",
  auth_failed: "google sign in didn’t go through. try again?",
  no_code: "google sign in didn’t go through. try again?",
};

export function LoginCard() {
  const error = useSearchParams().get("error");
  const [busy, setBusy] = useState(false);

  async function signIn() {
    setBusy(true);
    const { error } = await createClient().auth.signInWithOAuth({
      provider: "google",
      options: { redirectTo: `${window.location.origin}/auth/callback` },
    });
    if (error) setBusy(false);
  }

  return (
    <section className="sheet import-card torn-bottom" style={{ width: "min(100%, 560px)", margin: 0 }}>
      <span className="tape" style={{ top: 10, left: "50%", width: 120, height: 26, marginLeft: -60, background: "var(--tape-pink)", transform: "rotate(-3deg)" }} />
      <p style={{ margin: "0 0 18px" }}><span className="wordmark">RECIPES</span></p>
      <h1>open the recipe box</h1>
      <p>Sign in with Google to see your recipes.</p>
      <div style={{ display: "flex", flexDirection: "column", gap: 16, alignItems: "flex-start" }}>
        <button type="button" className="stamp-button" onClick={signIn} disabled={busy}>
          {busy ? "ONE SEC…" : "SIGN IN WITH GOOGLE →"}
        </button>
        {error && <p className="error-note" role="alert">{ERRORS[error] ?? "something went wrong. try again?"}</p>}
      </div>
    </section>
  );
}
