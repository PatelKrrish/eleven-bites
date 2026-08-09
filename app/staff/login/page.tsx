"use client";

import { FormEvent, Suspense, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { LockKeyhole } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { getSupabaseConfig } from "@/lib/supabase/config";
import { useStore } from "@/components/store";

function LoginForm() {
  const router = useRouter();
  const params = useSearchParams();
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [mode, setMode] = useState<"login" | "signup">("login");
  const { configured } = getSupabaseConfig();
  const { logoutCustomer, cafeProfile } = useStore();

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setLoading(true);
    try {
      const form = new FormData(event.currentTarget);
      const email = String(form.get("email"));
      const password = String(form.get("password"));

      const supabase = createClient();
      if (!supabase) throw new Error("Supabase is not configured yet.");

      if (mode === "signup") {
        const name = String(form.get("name"));
        const { error: signUpError } = await supabase.auth.signUp({
          email,
          password,
          options: {
            data: {
              display_name: name,
              role: "staff"
            }
          }
        });
        if (signUpError) throw signUpError;
      } else {
        const { error: signInError } = await supabase.auth.signInWithPassword({
          email,
          password
        });
        if (signInError) throw signInError;
      }

      logoutCustomer();
      document.cookie = "guest_admin=true; path=/; max-age=3600; SameSite=Lax";
      router.replace(params?.get("next") || "/admin");
      router.refresh();
    } catch (err: any) {
      setError(err.message || "Failed to authenticate.");
    } finally {
      setLoading(false);
    }
  }

  function continueAsGuest() {
    logoutCustomer();
    document.cookie = "guest_admin=true; path=/; max-age=3600; SameSite=Lax";
    router.replace(params?.get("next") || "/admin");
    router.refresh();
  }

  const denied = params?.get("error") === "not_staff";
  return (
    <main className="staff-login-page">
      <section className="staff-login-brand">
        <div>
          <span className="kicker">PRIVATE STAFF AREA</span>
          <h1>The quiet side<br />of the counter.</h1>
        </div>
      </section>
      <section className="staff-login-panel">
        <form onSubmit={handleSubmit}>
          <span className="login-lock"><LockKeyhole /></span>
          <h2>{mode === "login" ? "Staff sign in" : "Staff sign up"}</h2>
          <p>{mode === "login" ? "Use the account provided by your café owner." : `Create a staff account for ${cafeProfile?.name || "Eleven Bites"}.`}</p>
          
          {!configured && (
            <div className="setup-warning">
              <b>Supabase setup required</b>
              <span>Add the project URL and publishable key to <code>.env.local</code> before signing in.</span>
            </div>
          )}
          {denied && <p className="form-error">This account does not have café staff access.</p>}
          
          {mode === "signup" && (
            <label className="field">
              Display name
              <input name="name" required placeholder="Your name" disabled={!configured} />
            </label>
          )}
          
          <label className="field">
            Email address
            <input name="email" type="email" autoComplete="email" required placeholder="staff@yourcafe.com" disabled={!configured} />
          </label>
          
          <label className="field">
            Password
            <input name="password" type="password" autoComplete="current-password" required placeholder="••••••••" disabled={!configured} />
          </label>
          
          {error && <p className="form-error">{error}</p>}
          
          <button className="primary-button full-button" disabled={!configured || loading}>
            {loading ? "Processing…" : mode === "login" ? "Sign in to dashboard" : "Sign up as staff"}
          </button>
          
          <div style={{ marginTop: "16px", textAlign: "center", fontSize: "13px" }}>
            {mode === "login" ? (
              <button type="button" className="text-button" onClick={() => setMode("signup")} style={{ background: "transparent", border: 0, padding: 0, cursor: "pointer" }}>
                Need an account? Sign up
              </button>
            ) : (
              <button type="button" className="text-button" onClick={() => setMode("login")} style={{ background: "transparent", border: 0, padding: 0, cursor: "pointer" }}>
                Already have an account? Sign in
              </button>
            )}
          </div>

          <div style={{ marginTop: "24px", borderTop: "1px solid var(--line)", paddingTop: "16px" }}>
            <button
              type="button"
              className="text-button"
              onClick={continueAsGuest}
              style={{ display: "block", width: "100%", textAlign: "center", border: 0, borderBottom: "1px solid var(--ink)", background: "transparent", padding: "8px 0" }}
            >
              Continue as Guest Admin
            </button>
          </div>
          
          <small className="login-help" style={{ marginTop: "16px", display: "block" }}>
            Development Bypass available above for testing dashboard access without credentials.
          </small>
        </form>
      </section>
    </main>
  );
}

export default function StaffLoginPage() {
  return <Suspense fallback={<main className="staff-login-page" />}><LoginForm /></Suspense>;
}
