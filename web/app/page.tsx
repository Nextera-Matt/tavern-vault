"use client";

import { FormEvent, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { D20 } from "@/components/D20";
import { MarketingPage } from "@/components/MarketingPage";
import { MotionPage } from "@/components/Motion";
import { ThemeMenu } from "@/components/ThemeProvider";
import { ApiError, api } from "@/lib/api";
import { APP_HOST, SITE_URL, isMarketingHost } from "@/lib/site";
import type { MeUser } from "@/lib/types";

export default function LoginPage() {
  const router = useRouter();
  const [marketing, setMarketing] = useState(false);
  const [hosted, setHosted] = useState(false);
  const [tab, setTab] = useState<"signup" | "login">("login");
  const [error, setError] = useState("");
  const [signupCode, setSignupCode] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [password, setPassword] = useState("");
  const [loginName, setLoginName] = useState("");
  const [loginPassword, setLoginPassword] = useState("");

  useEffect(() => {
    if (isMarketingHost(window.location.hostname)) {
      setMarketing(true);
      return;
    }
    setHosted(window.location.hostname === APP_HOST);
    api<{ user: MeUser }>("/api/me")
      .then(() => router.replace("/vault/"))
      .catch(() => undefined);
  }, [router]);

  async function onSignup(e: FormEvent) {
    e.preventDefault();
    setError("");
    if (!signupCode.trim()) return setError("Enter your signup code.");
    if (!displayName.trim()) return setError("Choose a display name.");
    if (password.length < 6) return setError("Password must be at least 6 characters.");
    try {
      await api("/api/signup", {
        method: "POST",
        body: JSON.stringify({ signupCode, displayName, password }),
      });
      router.push("/vault/");
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Something went wrong.");
    }
  }

  async function onLogin(e: FormEvent) {
    e.preventDefault();
    setError("");
    if (!loginName.trim() || !loginPassword) return setError("Enter your name and password.");
    try {
      await api("/api/login", {
        method: "POST",
        body: JSON.stringify({ displayName: loginName, password: loginPassword }),
      });
      router.push("/vault/");
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Something went wrong.");
    }
  }

  if (marketing) return <MarketingPage />;

  return (
    <MotionPage>
      <div className="sign-in">
        <section className="sign-in-hero">
          <div className="flex items-center justify-between gap-4">
            <p className="display-name text-2xl">Tavern Vault</p>
            <ThemeMenu />
          </div>
          <div className="sign-in-pitch">
            <D20 className="sign-in-die" />
            <div>
              <h1 className="display-name sign-in-headline">Your sheet, your party&rsquo;s map, and the dice.</h1>
              <p className="mt-4 max-w-[34ch] text-lg text-[var(--ink-dim)]">
                One table for your group: live hit points, a shared battle map, initiative, and the call.
              </p>
            </div>
          </div>
          <p className="max-w-[44ch] text-sm text-[var(--ink-dim)]">
            New here? You need the signup code from whoever runs this server. Your GM&rsquo;s invite code comes later,
            once you&rsquo;re in.
            {hosted ? (
              <>
                {" "}
                <a className="underline" href={`${SITE_URL}#start`}>
                  How to get the code
                </a>
              </>
            ) : null}
          </p>
        </section>

        <section className="sign-in-panel">
          <div className="w-full max-w-sm">
            <div className="sign-in-tabs" role="tablist" aria-label="Account">
              <button
                type="button"
                role="tab"
                aria-selected={tab === "login"}
                className="sign-in-tab"
                onClick={() => {
                  setTab("login");
                  setError("");
                }}
              >
                Sign in
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={tab === "signup"}
                className="sign-in-tab"
                onClick={() => {
                  setTab("signup");
                  setError("");
                }}
              >
                Create account
              </button>
            </div>

            {tab === "signup" ? (
              <form onSubmit={(e) => void onSignup(e)} className="flex flex-col gap-5">
                <div>
                  <label className="label mb-1.5" htmlFor="signup-code">Signup code</label>
                  <input id="signup-code" className="field-input" value={signupCode} onChange={(e) => setSignupCode(e.target.value)} placeholder="What is the music of life?" autoComplete="off" />
                </div>
                <div>
                  <label className="label mb-1.5" htmlFor="signup-name">Your name</label>
                  <input id="signup-name" className="field-input" value={displayName} onChange={(e) => setDisplayName(e.target.value)} placeholder="You sign in with this" autoComplete="username" />
                </div>
                <div>
                  <label className="label mb-1.5" htmlFor="signup-password">Password</label>
                  <input id="signup-password" className="field-input" type="password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="At least 6 characters" autoComplete="new-password" />
                </div>
                <button className="btn btn-primary mt-1 w-full py-3 text-base" type="submit">
                  Create account
                </button>
              </form>
            ) : (
              <form onSubmit={(e) => void onLogin(e)} className="flex flex-col gap-5">
                <div>
                  <label className="label mb-1.5" htmlFor="login-name">Name</label>
                  <input id="login-name" className="field-input" value={loginName} onChange={(e) => setLoginName(e.target.value)} autoComplete="username" />
                </div>
                <div>
                  <label className="label mb-1.5" htmlFor="login-password">Password</label>
                  <input id="login-password" className="field-input" type="password" value={loginPassword} onChange={(e) => setLoginPassword(e.target.value)} autoComplete="current-password" />
                </div>
                <button className="btn btn-primary mt-1 w-full py-3 text-base" type="submit">
                  Sign in
                </button>
                <p className="text-sm text-[var(--ink-dim)]">
                  Forgot your password? A site admin can set a new one for you.
                  {hosted ? (
                    <>
                      {" "}
                      Ask at{" "}
                      <a className="underline" href="mailto:innkeeper@tavernvault.co.uk">
                        innkeeper@tavernvault.co.uk
                      </a>
                      .
                    </>
                  ) : null}
                </p>
              </form>
            )}
            <p className="mt-4 min-h-[1.2em] text-sm text-[var(--danger)]" role="alert">{error}</p>
          </div>
        </section>
      </div>
    </MotionPage>
  );
}
