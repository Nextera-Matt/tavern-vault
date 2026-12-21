"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { MotionPage } from "@/components/Motion";
import { TopBar } from "@/components/TopBar";
import { ApiError, api, utcStamp } from "@/lib/api";
import { characterLevel } from "@/lib/sheet";
import type { MeUser, SessionSummary, VaultCharacter } from "@/lib/types";

/** Subtitles are stored as sanitised HTML (entities like &middot;). The Vault shows them as text. */
function plainSubtitle(html: string | undefined): string {
  if (!html) return "";
  const doc = new DOMParser().parseFromString(html, "text/html");
  return (doc.body.textContent || "").trim();
}

function editedOn(stamp: string): string {
  return utcStamp(stamp).toLocaleDateString(undefined, { day: "numeric", month: "short" });
}

function plural(n: number, word: string): string {
  return `${n} ${word}${n === 1 ? "" : "s"}`;
}

export default function VaultPage() {
  const router = useRouter();
  const [me, setMe] = useState<MeUser | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [sessions, setSessions] = useState<SessionSummary[]>([]);
  const [characters, setCharacters] = useState<VaultCharacter[]>([]);
  const [invite, setInvite] = useState("");
  const [joinError, setJoinError] = useState("");
  const [sessionName, setSessionName] = useState("");
  const [createError, setCreateError] = useState("");
  const [createdInvite, setCreatedInvite] = useState<{ code: string; name: string } | null>(null);
  const [copied, setCopied] = useState(false);

  async function load() {
    try {
      const meData = await api<{ user: MeUser }>("/api/me");
      setMe(meData.user);
      const [sess, vault] = await Promise.all([
        api<{ sessions: SessionSummary[] }>("/api/sessions"),
        api<{ characters: VaultCharacter[] }>("/api/vault"),
      ]);
      setSessions(sess.sessions);
      setCharacters(vault.characters);
      setLoaded(true);
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) router.replace("/");
    }
  }

  useEffect(() => {
    void load();
  }, []);

  async function createSession() {
    setCreateError("");
    const name = sessionName.trim();
    if (!name) return setCreateError("Give the session a name first.");
    try {
      const data = await api<{ id: number; inviteCode: string }>("/api/sessions", {
        method: "POST",
        body: JSON.stringify({ name }),
      });
      setSessionName("");
      setCreatedInvite({ code: data.inviteCode, name });
      setCopied(false);
      await load();
    } catch (err) {
      setCreateError(err instanceof ApiError ? err.message : "The session was not created. Try again.");
    }
  }

  async function joinSession() {
    setJoinError("");
    const inviteCode = invite.trim();
    if (!inviteCode) return setJoinError("Paste the invite code from your GM.");
    try {
      const data = await api<{ session: { id: number } }>("/api/join-session", {
        method: "POST",
        body: JSON.stringify({ inviteCode }),
      });
      router.push(`/session/?id=${data.session.id}`);
    } catch (err) {
      setJoinError(err instanceof ApiError ? err.message : "That code did not work. Check it with your GM.");
    }
  }

  async function deleteCharacter(c: VaultCharacter) {
    if (!window.confirm(`Delete "${c.name}" from ${c.sessionName}? This cannot be undone.`)) return;
    await api(`/api/characters/${c.id}`, { method: "DELETE" });
    await load();
  }

  const empty = loaded && sessions.length === 0;

  return (
    <MotionPage>
      <TopBar name={me?.displayName} isSiteAdmin={me?.isSiteAdmin} />
      <main className="vault">
        <h1 className="display-name vault-title">{me ? `${me.displayName}\u2019s vault` : "Vault"}</h1>

        <div className={`vault-grid ${empty ? "is-empty" : ""}`}>
          <section className="vault-sessions" aria-label="Your sessions">
            {empty ? (
              <div className="vault-empty">
                <p className="display-name text-2xl">You&rsquo;re not at a table yet.</p>
                <p className="mt-3 max-w-[46ch] text-[var(--ink-dim)]">
                  Paste the invite code your GM sent you, or start a session and run it yourself. Your characters
                  will be listed here, under the session they belong to.
                </p>
              </div>
            ) : null}

            {sessions.map((s) => {
              const mine = characters.filter((c) => c.sessionId === s.id);
              return (
                <article key={s.id} className="vault-session">
                  <header className="vault-session-head">
                    <div className="min-w-0">
                      <h2 className="display-name vault-session-name">
                        <Link href={`/session/?id=${s.id}`}>{s.name}</Link>
                      </h2>
                      <p className="mt-1 text-sm text-[var(--ink-dim)]">
                        <span className="role-tag">{s.isAdmin ? "GM" : "Player"}</span>
                        {plural(s.memberCount, "member")}, {plural(s.characterCount, "character")} in all
                      </p>
                    </div>
                    <div className="flex shrink-0 gap-2">
                      <Link href={`/table/?id=${s.id}`} className="btn">
                        Table
                      </Link>
                      <Link href={`/session/?id=${s.id}`} className="btn">
                        Open session
                      </Link>
                    </div>
                  </header>

                  {mine.length ? (
                    <ul className="vault-characters">
                      {mine.map((c) => {
                        const subtitle = plainSubtitle(c.subtitle);
                        const level = characterLevel({ level: c.level ?? undefined, subtitle });
                        const hpMax = c.hpMax ?? 0;
                        const hpCur = c.hpCur ?? 0;
                        const pct = hpMax > 0 ? Math.max(0, Math.min(100, (hpCur / hpMax) * 100)) : 0;
                        return (
                          <li key={c.id} className="vault-character">
                            <div className="min-w-0">
                              <Link href={`/sheet/?id=${c.id}`} className="display-name vault-character-name">
                                {c.name}
                              </Link>
                              <p className="text-sm text-[var(--ink-dim)]">
                                {[level ? `Level ${level}` : "", subtitle].filter(Boolean).join(", ") || "No class yet"}
                              </p>
                            </div>
                            <dl className="vault-vitals">
                              <div>
                                <dt>HP</dt>
                                <dd>
                                  {hpCur}
                                  <span className="text-[var(--ink-dim)]">/{hpMax}</span>
                                </dd>
                                <span className="vault-hp" aria-hidden="true">
                                  <span style={{ width: `${pct}%` }} className={pct <= 25 ? "is-low" : ""} />
                                </span>
                              </div>
                              <div>
                                <dt>AC</dt>
                                <dd>{c.ac ?? 10}</dd>
                              </div>
                            </dl>
                            <div className="vault-character-actions">
                              <span className="hidden text-xs text-[var(--ink-dim)] sm:inline">Edited {editedOn(c.updatedAt)}</span>
                              <Link href={`/sheet/?id=${c.id}`} className="btn">
                                Open sheet
                              </Link>
                              <button type="button" className="btn btn-quiet btn-danger" onClick={() => void deleteCharacter(c)}>
                                Delete
                              </button>
                            </div>
                          </li>
                        );
                      })}
                    </ul>
                  ) : (
                    <p className="vault-none">
                      No character of yours here yet.{" "}
                      <Link href={`/session/?id=${s.id}`} className="underline underline-offset-2">
                        Make one in the session
                      </Link>
                      .
                    </p>
                  )}
                </article>
              );
            })}
          </section>

          <aside className="vault-rail">
            <form
              className="vault-rail-block"
              onSubmit={(e) => {
                e.preventDefault();
                void joinSession();
              }}
            >
              <h2 className="text-base font-semibold">Join a session</h2>
              <p className="mb-3 text-sm text-[var(--ink-dim)]">Your GM sends the invite code.</p>
              <label className="sr-only" htmlFor="join-code">
                Invite code
              </label>
              <div className="flex gap-2">
                <input
                  id="join-code"
                  className="field-input font-[family-name:var(--font-mono)]"
                  placeholder="e.g. 3CKPVH7O"
                  value={invite}
                  onChange={(e) => setInvite(e.target.value)}
                  autoComplete="off"
                />
                <button type="submit" className="btn">
                  Join
                </button>
              </div>
              {joinError ? <p className="mt-2 text-sm text-[var(--danger)]" role="alert">{joinError}</p> : null}
            </form>

            <form
              className="vault-rail-block"
              onSubmit={(e) => {
                e.preventDefault();
                void createSession();
              }}
            >
              <h2 className="text-base font-semibold">Start a session</h2>
              <p className="mb-3 text-sm text-[var(--ink-dim)]">You&rsquo;ll be its GM and get an invite code to share.</p>
              <label className="sr-only" htmlFor="new-session">
                Session name
              </label>
              <div className="flex gap-2">
                <input
                  id="new-session"
                  className="field-input"
                  placeholder="Curse of Strahd, Tuesdays"
                  value={sessionName}
                  onChange={(e) => setSessionName(e.target.value)}
                />
                <button type="submit" className="btn">
                  Start
                </button>
              </div>
              {createError ? <p className="mt-2 text-sm text-[var(--danger)]" role="alert">{createError}</p> : null}
              {createdInvite ? (
                <div className="vault-invite" role="status">
                  <p className="text-sm">
                    Started <strong>{createdInvite.name}</strong>. Send your players this invite code:
                  </p>
                  <div className="mt-2 flex items-center gap-3">
                    <code className="vault-invite-code">{createdInvite.code}</code>
                    <button
                      type="button"
                      className="btn"
                      onClick={() => {
                        void navigator.clipboard.writeText(createdInvite.code).then(() => setCopied(true));
                      }}
                    >
                      {copied ? "Copied" : "Copy code"}
                    </button>
                  </div>
                </div>
              ) : null}
            </form>
          </aside>
        </div>
      </main>
    </MotionPage>
  );
}
