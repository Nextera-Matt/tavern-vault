"use client";

import { createElement, useEffect, useLayoutEffect, useRef, useState, type FormEvent, type InputHTMLAttributes } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AutocompleteInput } from "@/components/AutocompleteInput";
import { ConditionPicker } from "@/components/ConditionPicker";
import { GearBag } from "@/components/GearBag";
import { ClassChoicePanel, LEVEL_TIP, LevelGuide } from "@/components/LevelGuide";
import { DiceTray, type AnnouncedRoll, type DiceHandle } from "@/components/DiceTray";
import { MotionPage } from "@/components/Motion";
import { Menu } from "@/components/Menu";
import { ThemeMenu } from "@/components/ThemeProvider";
import { ApiError, api } from "@/lib/api";
import { refetchOnReconnect } from "@/lib/sse";
import { ABILITY_LABEL, choiceSummary, readChoices } from "@/lib/classes";
import { removeOtherCondition, setExhaustionLevel, toggleCondition } from "@/lib/conditions";
import { repairLoadedSheet, syncAutomaticTotals } from "@/lib/creation";
import {
  applyDerived,
  applyHpChange,
  deriveCombat,
  derivedSpellRoll,
  spendResource,
  takeLongRest,
  takeShortRest,
  type DerivedCombat,
} from "@/lib/derive";
import { applyCatalogToGear, normalizeGearList, type GearCatalog } from "@/lib/gear";
import { findItem, findSpell, loadContent, loadSessionSources, sourceLabel, type LoadedContent } from "@/lib/content";
import { beyondLookupName, dndBeyondSearchUrl } from "@/lib/dndbeyond";
import { libraryFeature, libraryItem, librarySpell, librarySpellLine, loadLibrary, type LibraryEntry } from "@/lib/library";
import { rulesParagraphs, srdEquipment, srdSpellLine, useSrdSpells } from "@/lib/srd";
import { RulesTip, type RulesTipContent } from "@/components/RulesTip";
import {
  LANGUAGE_LIST,
  SKILL_LIST,
  WEAPON_LIST,
  characterLevel,
  derivedInit,
  derivedSkillVal,
  shownSkillModifier,
  fmtMod,
  initIsAuto,
  mergeSpellFreeUses,
  mod,
  normalizeSlots,
  normalizeSpellCard,
  ordinal,
  resolveCast,
  storedCharacterLevel,
  parseModifier,
  skillIsAuto,
} from "@/lib/sheet";
import type { Attack, CharacterData, CharacterPayload, SessionCharacter, SessionSummary, SpellCard } from "@/lib/types";

const SHEET_PANELS = ["vitals", "attacks", "spells", "gear", "story"] as const;
const SHEET_MODE_KEY = "sheetMode";
type SheetPanel = (typeof SHEET_PANELS)[number];

const PANEL_LABELS: { id: SheetPanel; label: string }[] = [
  { id: "vitals", label: "I. Vitals" },
  { id: "attacks", label: "II. Combat" },
  { id: "spells", label: "III. Spells" },
  { id: "gear", label: "IV. Gear" },
  { id: "story", label: "V. Journal" },
];

function readSheetPanel(hash: string): SheetPanel | null {
  const id = hash.replace(/^#/, "");
  return (SHEET_PANELS as readonly string[]).includes(id) ? (id as SheetPanel) : null;
}

function loadedSheet(data: CharacterData): CharacterData {
  return {
    ...data,
    attacks: data.attacks || [],
    slots: normalizeSlots(data.slots),
    cantrips: (data.cantrips || []).map((card) => normalizeSpellCard(card)),
    prepared: (data.prepared || []).map((card) => normalizeSpellCard(card)),
    gear: normalizeGearList(data.gear),
  };
}

/** Combat fields a table event carries. Notes, gear, and in-progress typing stay on the sheet. */
function applyRemoteCombat(sheet: CharacterData, character: SessionCharacter, keepName: boolean): CharacterData {
  const tempHp = character.tempHp ?? 0;
  return {
    ...sheet,
    charName: keepName ? sheet.charName : character.name,
    slots: character.slots ?? sheet.slots,
    prepared: mergeSpellFreeUses(sheet.prepared, character.spellFreeUsed),
    vitals: {
      ...sheet.vitals,
      ac: character.ac,
      hpCur: character.hpCur,
      hpMax: character.hpMax,
      tempHp,
      conditions: character.conditions,
      resourcesUsed: character.resourcesUsed ?? sheet.vitals.resourcesUsed,
    },
  };
}

function combatFieldsMatch(sheet: CharacterData, character: SessionCharacter): boolean {
  const tempHp = character.tempHp ?? 0;
  return (
    sheet.vitals.hpCur === character.hpCur &&
    sheet.vitals.hpMax === character.hpMax &&
    sheet.vitals.ac === character.ac &&
    (sheet.vitals.tempHp ?? 0) === tempHp &&
    (sheet.vitals.conditions || "") === (character.conditions || "") &&
    (!character.slots || JSON.stringify(sheet.slots) === JSON.stringify(character.slots)) &&
    (!character.resourcesUsed ||
      JSON.stringify(sheet.vitals.resourcesUsed || {}) === JSON.stringify(character.resourcesUsed)) &&
    JSON.stringify(mergeSpellFreeUses(sheet.prepared, character.spellFreeUsed)) === JSON.stringify(sheet.prepared)
  );
}

function readRemote(slot: { current: SessionCharacter | null }): SessionCharacter | null {
  return slot.current;
}

function combatSignature(sheet: CharacterData): string {
  const resources = sheet.vitals.resourcesUsed || {};
  const spent: Record<string, number> = {};
  for (const key of Object.keys(resources).sort()) spent[key] = resources[key] ?? 0;
  return JSON.stringify({
    ac: sheet.vitals.ac,
    hpCur: sheet.vitals.hpCur,
    hpMax: sheet.vitals.hpMax,
    tempHp: sheet.vitals.tempHp ?? 0,
    conditions: sheet.vitals.conditions || "",
    resourcesUsed: spent,
    slots: sheet.slots,
    free: (sheet.prepared || []).map((spell) => [spell.name, spell.freeUsed ?? 0]),
  });
}

export default function CharacterSheet({ charId }: { charId: string }) {
  const router = useRouter();
  const [payload, setPayload] = useState<CharacterPayload | null>(null);
  const [state, setState] = useState<CharacterData | null>(null);
  const [saveLabel, setSaveLabel] = useState("loading…");
  const [error, setError] = useState("");
  const [historyOpen, setHistoryOpen] = useState(false);
  const [versions, setVersions] = useState<{ id: number; savedAt: string }[]>([]);
  const [sessions, setSessions] = useState<SessionSummary[]>([]);
  const [moveTo, setMoveTo] = useState("");
  const [mode, setMode] = useState<"chronicle" | "table">("chronicle");
  const [page, setPage] = useState<SheetPanel>("vitals");
  const [levelGuide, setLevelGuide] = useState<{ from: number; to: number } | null>(null);
  const [levelJumpNote, setLevelJumpNote] = useState("");
  const [rollError, setRollError] = useState("");
  /** True once the Chronicle header has scrolled out of view; the sheet bar then shows HP and AC. */
  const [headerGone, setHeaderGone] = useState(false);
  /** Vitals edit mode: scores, proficiencies, typed bonuses and Auto. Off, the panel is for rolling. */
  const [editingVitals, setEditingVitals] = useState(false);
  /** Combat screen rows whose details are open, by key ("atk-0", "spell-p-2"). */
  const [openDetails, setOpenDetails] = useState<Set<string>>(() => new Set());
  const headerRef = useRef<HTMLElement | null>(null);
  const dice = useRef<DiceHandle | null>(null);
  const saveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const inFlight = useRef(false);
  const saveRequested = useRef(false);
  const stateRef = useRef<CharacterData | null>(null);
  const payloadRef = useRef<CharacterPayload | null>(null);
  const ownerRef = useRef(true);
  const updatedAtRef = useRef("");
  /** Body the next PUT will send. Combat events patch this instead of a closed-over snapshot. */
  const pendingSaveRef = useRef<CharacterData | null>(null);
  const remoteCombatRef = useRef<SessionCharacter | null>(null);
  const deferredCombatRef = useRef<SessionCharacter | null>(null);
  /** True after the player edits HP, slots, or resources, until a newer table event arrives. */
  const localCombatDirtyRef = useRef(false);
  const dropSavesRef = useRef(false);
  const sentBodyRef = useRef<CharacterData | null>(null);
  const sentIfMatchRef = useRef("");
  const gearTouched = useRef(false);
  const gearCatalogRef = useRef<GearCatalog | null>(null);
  const srdSpells = useSrdSpells();
  const [library, setLibrary] = useState<LibraryEntry[]>([]);
  const [content, setContent] = useState<LoadedContent | null>(null);

  function presentSheet(data: CharacterData): CharacterData {
    const loaded = loadedSheet(data);
    const catalog = gearCatalogRef.current;
    const geared = catalog ? { ...loaded, gear: applyCatalogToGear(loaded.gear, catalog) } : loaded;
    return repairLoadedSheet(geared);
  }

  /** Loaded data with live numbers applied. If that changed anything, the owner's copy is saved so the roster matches. */
  function showLoadedSheet(data: CharacterData) {
    const repaired = presentSheet(data);
    const live = structuredClone(repaired);
    applyDerived(live);
    if (ownerRef.current && JSON.stringify(live) !== JSON.stringify(repaired)) saveRequested.current = true;
    setState(live);
  }

  useEffect(() => {
    payloadRef.current = payload;
  }, [payload]);

  function cancelQueuedSave() {
    if (saveTimer.current) clearTimeout(saveTimer.current);
    saveTimer.current = null;
    pendingSaveRef.current = null;
    saveRequested.current = false;
  }

  function withRemoteCombat(next: CharacterData): CharacterData {
    const remote = remoteCombatRef.current;
    if (!remote || localCombatDirtyRef.current) return next;
    if (remote.updatedAt !== updatedAtRef.current) return next;
    if (combatFieldsMatch(next, remote)) return next;
    return applyRemoteCombat(next, remote, true);
  }

  function scheduleSave(next: CharacterData) {
    if (!ownerRef.current || dropSavesRef.current) return;
    pendingSaveRef.current = withRemoteCombat(next);
    setSaveLabel("saving…");
    if (saveTimer.current) clearTimeout(saveTimer.current);
    saveTimer.current = setTimeout(() => {
      const latest = pendingSaveRef.current;
      if (latest) void doSave(latest);
    }, 500);
  }

  // The updater only returns the next sheet. Saving happens after commit.
  function patch(mutator: (draft: CharacterData) => void) {
    if (!stateRef.current) return;
    saveRequested.current = true;
    setState((prev) => {
      if (!prev) return prev;
      const next = structuredClone(prev);
      const before = combatSignature(prev);
      mutator(next);
      if (combatSignature(next) !== before) localCombatDirtyRef.current = true;
      applyDerived(next);
      return next;
    });
  }

  useEffect(() => {
    stateRef.current = state;
    if (!state || !saveRequested.current) return;
    saveRequested.current = false;
    scheduleSave(state);
  }, [state]);

  function sheetForSave(data: CharacterData): CharacterData {
    const source = stateRef.current ?? data;
    const attacks = Array.isArray(data.attacks) ? data.attacks : source.attacks;
    const cantrips = Array.isArray(data.cantrips) ? data.cantrips : source.cantrips;
    const prepared = Array.isArray(data.prepared) ? data.prepared : source.prepared;
    const { attacks: _attacks, cantrips: _cantrips, prepared: _prepared, ...rest } = data;
    return {
      ...rest,
      ...(Array.isArray(attacks) ? { attacks } : {}),
      ...(Array.isArray(cantrips) ? { cantrips } : {}),
      ...(Array.isArray(prepared) ? { prepared } : {}),
    } as CharacterData;
  }

  async function doSave(fallback: CharacterData) {
    if (dropSavesRef.current) return;
    if (inFlight.current) {
      if (!pendingSaveRef.current) pendingSaveRef.current = withRemoteCombat(fallback);
      if (saveTimer.current) clearTimeout(saveTimer.current);
      saveTimer.current = setTimeout(() => {
        const latest = pendingSaveRef.current ?? stateRef.current;
        if (latest) void doSave(latest);
      }, 300);
      return;
    }

    const data = withRemoteCombat(pendingSaveRef.current ?? fallback);
    const ifMatch = updatedAtRef.current;
    const body = sheetForSave(data);
    pendingSaveRef.current = null;
    sentBodyRef.current = body;
    sentIfMatchRef.current = ifMatch;
    deferredCombatRef.current = null;
    inFlight.current = true;
    let followUp: CharacterData | null = null;
    try {
      const saved = await api<{ ok: boolean; updatedAt: string }>(`/api/characters/${charId}`, {
        method: "PUT",
        headers: ifMatch ? { "If-Match": ifMatch } : undefined,
        body: JSON.stringify(body),
      });
      if (saved.updatedAt && saved.updatedAt > updatedAtRef.current) updatedAtRef.current = saved.updatedAt;
      const deferred = readRemote(deferredCombatRef);
      deferredCombatRef.current = null;
      if (deferred && ownerRef.current) {
        const savedStamp = saved.updatedAt || "";
        const newerOnServer = deferred.updatedAt > savedStamp;
        const wroteOverCombat =
          deferred.updatedAt === ifMatch && deferred.updatedAt !== savedStamp && !combatFieldsMatch(body, deferred);
        if (newerOnServer || wroteOverCombat) {
          if (newerOnServer && deferred.updatedAt > updatedAtRef.current) updatedAtRef.current = deferred.updatedAt;
          remoteCombatRef.current = deferred;
          localCombatDirtyRef.current = false;
          const combat = deferred;
          setState((prev) => (prev && !combatFieldsMatch(prev, combat) ? applyRemoteCombat(prev, combat, true) : prev));
          const queued = pendingSaveRef.current;
          if (wroteOverCombat || queued) {
            const base = queued ?? stateRef.current ?? body;
            pendingSaveRef.current = applyRemoteCombat(base, combat, true);
            followUp = pendingSaveRef.current;
          }
        }
      }
      if (!followUp) setSaveLabel("saved");
    } catch (err) {
      if (err instanceof ApiError && err.status === 409) {
        const keptMatch = updatedAtRef.current || ifMatch;
        dropSavesRef.current = true;
        cancelQueuedSave();
        deferredCombatRef.current = null;
        sentBodyRef.current = null;
        setSaveLabel("saved elsewhere — reloading");
        try {
          const p = await api<CharacterPayload>(`/api/characters/${charId}`);
          updatedAtRef.current = p.updatedAt || keptMatch;
          remoteCombatRef.current = null;
          localCombatDirtyRef.current = false;
          setPayload(p);
          gearTouched.current = false;
          saveRequested.current = false;
          showLoadedSheet(p.data);
          saveRequested.current = false;
          setSaveLabel("reloaded");
        } catch {
          // Keep the last If-Match. Clearing it would let the next save overwrite the newer sheet.
          if (!updatedAtRef.current) updatedAtRef.current = keptMatch;
          setSaveLabel("conflict — reload the page");
        } finally {
          dropSavesRef.current = false;
        }
        return;
      }
      setSaveLabel("save failed — retrying");
      if (!pendingSaveRef.current) pendingSaveRef.current = withRemoteCombat(stateRef.current ?? data);
      if (saveTimer.current) clearTimeout(saveTimer.current);
      saveTimer.current = setTimeout(() => {
        const latest = pendingSaveRef.current ?? stateRef.current;
        if (latest) void doSave(latest);
      }, 2000);
      return;
    } finally {
      inFlight.current = false;
    }
    if (followUp && !dropSavesRef.current) void doSave(followUp);
  }

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        await api("/api/me");
      } catch {
        router.replace("/");
        return;
      }
      try {
        const p = await api<CharacterPayload>(`/api/characters/${charId}`);
        if (cancelled) return;
        ownerRef.current = p.isOwner;
        updatedAtRef.current = p.updatedAt;
        setPayload(p);
        showLoadedSheet(p.data);
        setSaveLabel(p.isOwner ? "saved" : "");
        void loadLibrary(p.sessionId)
          .then((entries) => {
            if (!cancelled) setLibrary(entries);
          })
          .catch((err: unknown) => {
            console.error("Could not load the campaign library", { sessionId: p.sessionId, message: err instanceof Error ? err.message : String(err) });
          });
        void loadSessionSources(p.sessionId)
          .then((sources) => loadContent(sources))
          .then((loaded) => {
            if (!cancelled) setContent(loaded);
          })
          .catch((err: unknown) => {
            console.error("Could not load rules sources", { sessionId: p.sessionId, message: err instanceof Error ? err.message : String(err) });
          });
        if (p.isOwner) {
          const sess = await api<{ sessions: SessionSummary[] }>("/api/sessions");
          setSessions(sess.sessions.filter((s) => s.id !== p.sessionId));
        }
      } catch (err) {
        setError(
          err instanceof ApiError && err.status === 404
            ? "Character not found, or you don't have access to it."
            : "Could not load this character.",
        );
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [charId, router]);

  useLayoutEffect(() => {
    const fromHash = readSheetPanel(window.location.hash);
    if (fromHash) setPage(fromHash);
    function onHash() {
      const next = readSheetPanel(window.location.hash);
      if (next) setPage(next);
    }
    window.addEventListener("hashchange", onHash);
    window.addEventListener("popstate", onHash);
    return () => {
      window.removeEventListener("hashchange", onHash);
      window.removeEventListener("popstate", onHash);
    };
  }, []);

  // The mode is a per-browser habit: someone who plays from a phone at the table keeps that view.
  useEffect(() => {
    try {
      if (localStorage.getItem(SHEET_MODE_KEY) === "table") setMode("table");
    } catch {
      /* Storage can be unavailable; Chronicle is the default. */
    }
  }, []);

  const sheetLoaded = state != null;
  useEffect(() => {
    const el = headerRef.current;
    if (!el || mode === "table") {
      setHeaderGone(false);
      return;
    }
    const observer = new IntersectionObserver(([entry]) => setHeaderGone(!entry.isIntersecting), {
      rootMargin: "-56px 0px 0px 0px",
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, [sheetLoaded, mode]);

  useEffect(() => {
    if (!payload) return;
    const source = new EventSource(`/api/sessions/${payload.sessionId}/events`);
    const sessionId = payload.sessionId;
    refetchOnReconnect(source, () => {
      void api<CharacterPayload>(`/api/characters/${charId}`)
        .then((p) => {
          if (p.sessionId !== sessionId) return;
          ownerRef.current = p.isOwner;
          updatedAtRef.current = p.updatedAt;
          setPayload(p);
          showLoadedSheet(p.data);
          if (!inFlight.current) setSaveLabel(p.isOwner ? "saved" : "");
        })
        .catch((err: unknown) => {
          console.error("Could not refresh the sheet after reconnect", err);
        });
    });
    function onCharacter(ev: Event) {
      let message: { character?: SessionCharacter };
      try {
        message = JSON.parse((ev as MessageEvent).data) as { character?: SessionCharacter };
      } catch (err) {
        console.error("Could not read a table update", err);
        return;
      }
      const character = message.character;
      if (!character || character.id !== Number(charId)) return;
      const sent = sentBodyRef.current;
      const sentMatch = sentIfMatchRef.current;
      const stale = Boolean(updatedAtRef.current && character.updatedAt < updatedAtRef.current);
      // A save can land with a newer If-Match and an older body. Keep the combat
      // event for that version even if the echo already moved the stamp forward.
      const missedBySave =
        !!sent &&
        !!sentMatch &&
        !combatFieldsMatch(sent, character) &&
        character.updatedAt >= sentMatch &&
        (inFlight.current || character.updatedAt === sentMatch);
      if (stale && !missedBySave) return;

      const echoesSent = inFlight.current && !!sent && combatFieldsMatch(sent, character);
      if (echoesSent) {
        if (character.updatedAt > updatedAtRef.current) updatedAtRef.current = character.updatedAt;
        if (!deferredCombatRef.current) remoteCombatRef.current = character;
        return;
      }

      if (!stale && character.updatedAt) updatedAtRef.current = character.updatedAt;
      remoteCombatRef.current = character;
      if (ownerRef.current) localCombatDirtyRef.current = false;
      if (inFlight.current && sent && !combatFieldsMatch(sent, character)) deferredCombatRef.current = character;
      if (pendingSaveRef.current) {
        pendingSaveRef.current = applyRemoteCombat(pendingSaveRef.current, character, ownerRef.current);
      }
      if (missedBySave && !inFlight.current && ownerRef.current && !dropSavesRef.current) {
        const base = pendingSaveRef.current ?? stateRef.current ?? sent;
        if (base) {
          pendingSaveRef.current = applyRemoteCombat(base, character, true);
          setSaveLabel("saving…");
          if (saveTimer.current) clearTimeout(saveTimer.current);
          saveTimer.current = setTimeout(() => {
            const latest = pendingSaveRef.current;
            if (latest) void doSave(latest);
          }, 0);
        }
      }
      const displayed = stateRef.current;
      const sameOnScreen =
        !!displayed &&
        combatFieldsMatch(displayed, character) &&
        (ownerRef.current || displayed.charName === character.name);
      if (sameOnScreen) return;
      setState((prev) => (prev ? applyRemoteCombat(prev, character, ownerRef.current) : prev));
    }
    source.addEventListener("character", onCharacter);
    return () => {
      source.removeEventListener("character", onCharacter);
      source.close();
    };
  }, [payload?.sessionId, charId]);

  function announceRoll(roll: AnnouncedRoll) {
    const current = payloadRef.current;
    if (!current) return;
    const body: { label: string; detail: string; total: number; characterId?: number } = {
      label: roll.label,
      detail: roll.detail,
      total: roll.total,
    };
    if (current.isOwner) body.characterId = current.id;
    setRollError("");
    void api(`/api/sessions/${current.sessionId}/rolls`, {
      method: "POST",
      body: JSON.stringify(body),
    }).catch((err: unknown) => {
      console.error("Could not share dice roll", {
        sessionId: current.sessionId,
        message: err instanceof Error ? err.message : String(err),
      });
      setRollError("The table missed this roll.");
      setSaveLabel("not shared");
    });
  }

  if (error) return <p className="text-center text-[var(--danger)] py-20">{error}</p>;
  if (!state || !payload) return <p className="text-center text-[var(--ink-dim)] py-20">Loading…</p>;

  const isOwner = payload.isOwner;
  const headerSummary = choiceSummary(readChoices(state.choices));
  const sheet = state;
  const slots = Array.isArray(sheet.slots) ? sheet.slots : normalizeSlots(sheet.slots);
  const live: DerivedCombat = deriveCombat(sheet);

  /** Spell slot tiers. Owners tick slots anywhere; `editable` adds the buttons that change how many there are. */
  function renderSlots(editable: boolean) {
    return slots.map((tier, tierIdx) => (
          <div key={tier.level} className="flex flex-wrap items-center gap-x-1 gap-y-2 mb-2 text-sm">
            <span className="mr-1 font-semibold text-[var(--accent-dim)]">{ordinal(tier.level)} level</span>
            {Array.from({ length: tier.total }).map((_, i) => (
              <button
                key={i}
                type="button"
                disabled={!isOwner}
                className={`slot-pip ${i < tier.used ? "is-used" : ""}`}
                aria-label={`${ordinal(tier.level)} level slot ${i + 1} ${i < tier.used ? "used" : "available"}`}
                onClick={() =>
                  patch((d) => {
                    const t = (d.slots as typeof slots)[tierIdx];
                    t.used = i < t.used ? i : i + 1;
                  })
                }
              />
            ))}
            <span className="ml-1 mr-2 text-[var(--ink-dim)]">
              {tier.total - tier.used} of {tier.total} left
            </span>
            {editable ? (
              <>
                <button type="button" className="btn" aria-label={`Remove a ${ordinal(tier.level)} level slot`} onClick={() => patch((d) => { const t = (d.slots as typeof slots)[tierIdx]; d.vitals.slotsOverride = true; if (t.total > 0) { t.total--; t.used = Math.min(t.used, t.total); } })}>
                  −slot
                </button>
                <button type="button" className="btn" aria-label={`Add a ${ordinal(tier.level)} level slot`} onClick={() => patch((d) => { d.vitals.slotsOverride = true; (d.slots as typeof slots)[tierIdx].total++; })}>
                  +slot
                </button>
                {slots.length > 1 ? (
                  <button type="button" className="btn btn-quiet btn-danger" onClick={() => patch((d) => { d.vitals.slotsOverride = true; (d.slots as typeof slots).splice(tierIdx, 1); })}>
                    Remove level
                  </button>
                ) : null}
              </>
            ) : null}
          </div>
        ));
  }

  function spellTip(card: SpellCard): RulesTipContent | null {
    const lookupName = beyondLookupName(card.name || "", "spell") || (card.name || "");
    const fromLibrary = librarySpell(library, lookupName) || librarySpell(library, card.name || "");
    const spell = fromLibrary || (content ? findSpell(content, lookupName) || findSpell(content, card.name || "") : srdSpells?.get(lookupName.toLowerCase()) || srdSpells?.get((card.name || "").trim().toLowerCase()));
    if (!spell) {
      const href = dndBeyondSearchUrl("spell", card.name || "");
      if (!card.name && !card.info) return null;
      return {
        title: card.name || "Spell",
        facts: [],
        body: card.info || "",
        href: href || undefined,
        hrefLabel: "Look it up on D&D Beyond",
      };
    }
    const kind = spell.level === 0 ? `${spell.school} cantrip` : `${ordinal(spell.level)}-level ${spell.school}`;
    const facts = [kind, spell.castingTime, spell.range, spell.components, spell.duration];
    if (fromLibrary) facts.push(fromLibrary.source);
    else if (spell.source && typeof spell.source !== "string") facts.push(sourceLabel(spell.source));
    return { title: spell.name, facts, body: spell.description };
  }

  /** What the combat screen shows when a spell's name is tapped: library or loaded-source facts, else the card's own notes. */
  function spellDetails(card: SpellCard): CombatDetailsContent | null {
    const lookupName = beyondLookupName(card.name || "", "spell") || (card.name || "");
    const fromLibrary = librarySpell(library, lookupName) || librarySpell(library, card.name || "");
    const spell = fromLibrary || (content ? findSpell(content, lookupName) || findSpell(content, card.name || "") : srdSpells?.get(lookupName.toLowerCase()) || srdSpells?.get((card.name || "").trim().toLowerCase()));
    if (spell) {
      const rows: [string, string][] = [
        ["Casting time", spell.castingTime],
        ["Range", spell.range],
        ["Components", spell.components],
        ["Duration", spell.duration],
      ];
      if (fromLibrary) rows.push(["Source", fromLibrary.source]);
      else if (spell.source && typeof spell.source !== "string") rows.push(["Source", sourceLabel(spell.source)]);
      return {
        kind: spell.level === 0 ? `${spell.school} cantrip` : `${ordinal(spell.level)}-level ${spell.school.toLowerCase()}`,
        rows,
        body: spell.description,
      };
    }
    return card.info ? { kind: "", rows: [], body: card.info } : null;
  }

  function toggleDetails(key: string) {
    setOpenDetails((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  }

  function spellPlaceholder(card: SpellCard): string {
    const fromLibrary = librarySpell(library, card.name || "");
    if (fromLibrary) return librarySpellLine(fromLibrary);
    const spell = content ? findSpell(content, card.name || "") : srdSpells?.get((card.name || "").trim().toLowerCase());
    return spell ? srdSpellLine(spell) : "Cast time · range · duration";
  }

  function spellAuto(card: SpellCard): boolean | null {
    if (!derivedSpellRoll(sheet, card, Number(sheet.vitals.prof) || 0, live.spellAbility, live.level)) return null;
    return card.override !== true;
  }

  function showPanel(next: SheetPanel) {
    setPage(next);
    const url = new URL(window.location.href);
    if (url.hash === `#${next}`) return;
    url.hash = next;
    const nextUrl = `${url.pathname}${url.search}${url.hash}`;
    // Pass the existing history entry so Next.js does not treat a hash-only
    // push as a new navigation and drop ?id=, which unmounts the sheet.
    const current = window.history.state;
    if (current && typeof current === "object") {
      window.history.pushState(current, "", nextUrl);
    } else {
      window.history.pushState(null, "", nextUrl);
    }
  }

  function showMode(next: "chronicle" | "table") {
    setMode(next);
    try {
      localStorage.setItem(SHEET_MODE_KEY, next);
    } catch {
      /* Not remembered this time; nothing else depends on it. */
    }
    if (next === "chronicle") showPanel("vitals");
    window.scrollTo({ top: 0 });
  }

  /** `levelHint` is the SRD level, used when the card has none stored; casting then saves it. */
  function castPrepared(i: number, levelHint?: number) {
    const stored = sheet.prepared[i];
    if (!stored) return;
    const current = levelHint && !(Number(stored.level) > 0) ? { ...stored, level: levelHint } : stored;
    const slotTiers = Array.isArray(sheet.slots) ? sheet.slots : [];
    const result = resolveCast(current, slotTiers);
    if (result.level <= 0) return;
    const spentFreeUse = result.marked == null && result.freeUsed > Math.max(0, Math.floor(Number(current.freeUsed) || 0));
    if (result.marked == null && !spentFreeUse) {
      setSaveLabel(`no slot for ${current.name || "spell"}`);
      return;
    }
    patch((d) => {
      const spell = d.prepared[i];
      if (!spell) return;
      spell.level = result.level;
      spell.freeUsed = result.freeUsed;
      if (result.marked != null) d.slots = result.slots;
    });
  }

  function commitLevel(next: number) {
    const current = stateRef.current;
    if (!current) return;
    const prev = characterLevel(current);
    const stored = storedCharacterLevel(current);
    if (stored === next && prev === next) return;
    patch((d) => {
      d.vitals.level = next;
      if (typeof d.level === "number") d.level = next;
    });
    if (prev != null && (next === prev + 1 || next === prev - 1)) {
      setLevelJumpNote("");
      setLevelGuide({ from: prev, to: next });
    } else {
      setLevelGuide(null);
      if (prev != null && Math.abs(next - prev) > 1) {
        setLevelJumpNote("Step one level at a time so each gain or removal can be checked. This jump did not change hit points, spells, or features.");
      }
    }
  }

  const shownLevel = characterLevel(state);

  // ---------- At the table: one combat screen, nothing else ----------
  const hpPct = state.vitals.hpMax > 0 ? Math.max(0, Math.min(100, (state.vitals.hpCur / state.vitals.hpMax) * 100)) : 0;
  const initShown = initIsAuto(state.vitals) ? derivedInit(state.abilities) : state.vitals.init;
  const quickRolls = [
    { label: "Initiative", value: String(initShown || "+0") },
    ...state.abilities.map((a) => ({ label: `${a.key} save`, value: fmtMod(mod(a.score) + (a.save ? Number(state.vitals.prof) || 0 : 0)) })),
  ];
  const skillRolls = state.skills
    .filter((sk) => sk.name)
    .map((sk) => ({ label: sk.name, value: shownSkillModifier(state.abilities, state.vitals.prof, sk) }));
  const castable = [
    ...(state.cantrips || []).map((card, i) => ({ card, i, prepared: false })),
    ...(state.prepared || []).map((card, i) => ({ card, i, prepared: true })),
  ].filter(({ card }) => card?.name);

  const tableView = (
    <main className="combat-screen" aria-label="At the table">
      <div className="combat-head">
        <h1 className="display-name combat-name">{state.charName}</h1>
        <ConditionPicker
          value={state.vitals.conditions || ""}
          disabled={!isOwner}
          onToggle={(name) => patch((d) => { d.vitals.conditions = toggleCondition(d.vitals.conditions, name); })}
          onExhaustion={(level) => patch((d) => { d.vitals.conditions = setExhaustionLevel(d.vitals.conditions, level); })}
          onRemoveOther={(token) => patch((d) => { d.vitals.conditions = removeOtherCondition(d.vitals.conditions, token); })}
        />
      </div>

      <div className="combat-top">
        <section className="combat-hp surface" aria-label="Hit points">
          <p className="combat-hp-numbers">
            <span className="combat-hp-cur">{state.vitals.hpCur}</span>
            <span className="combat-hp-max">/ {state.vitals.hpMax} HP</span>
            {state.vitals.tempHp ? <span className="combat-hp-temp">+{state.vitals.tempHp} temp</span> : null}
          </p>
          <div className="hp-fill is-large" aria-hidden="true">
            <span className={hpPct <= 25 ? "is-low" : ""} style={{ width: `${hpPct}%` }} />
          </div>
          {isOwner ? <HpChange quick onHp={(amount) => patch((d) => { applyHpChange(d.vitals, amount); })} idPrefix="table-hp" /> : null}
        </section>

        <dl className="combat-stats">
          <div><dt>AC</dt><dd>{state.vitals.ac}</dd></div>
          <div><dt>Initiative</dt><dd>{initShown || "+0"}</dd></div>
          <div><dt>Speed</dt><dd>{state.vitals.speed}</dd></div>
          <div><dt>Proficiency</dt><dd>+{state.vitals.prof}</dd></div>
        </dl>
      </div>

      {isOwner ? (
        <PlayRow
          live={live}
          showHp={false}
          onHp={(amount) => patch((d) => { applyHpChange(d.vitals, amount); })}
          onSpend={(name, delta) => patch((d) => { spendResource(d, name, delta); })}
          onShortRest={() => patch((d) => { takeShortRest(d); })}
          onLongRest={() => {
            if (!window.confirm("Take a Long Rest? Hit points, slots, and limited uses come back, and one level of Exhaustion is removed.")) return;
            patch((d) => { takeLongRest(d); });
          }}
        />
      ) : null}

      <section className="combat-block" aria-labelledby="combat-attacks">
        <h2 id="combat-attacks">Attacks</h2>
        {(state.attacks || []).filter((a) => a?.name).length ? (
          <ul className="combat-list">
            {(state.attacks || []).filter((a) => a?.name).map((attack, i) => {
              const weapon = srdEquipment(beyondLookupName(attack.name, "item") || attack.name) || srdEquipment(attack.name);
              const details: CombatDetailsContent | null =
                weapon && weapon.kind === "weapon"
                  ? {
                      kind: `${weapon.category} ${weapon.range.toLowerCase()} weapon`,
                      rows: (
                        [
                          ["Damage", weapon.damage],
                          ["Properties", weapon.properties],
                          ["Mastery", weapon.mastery || ""],
                        ] as [string, string][]
                      ).filter(([, value]) => value),
                      body: weapon.description || "",
                    }
                  : null;
              const key = `atk-${i}`;
              return (
              <li key={i}>
                <CombatName name={attack.name} detailsId={`details-${key}`} hasDetails={!!details} open={openDetails.has(key)} onToggle={() => toggleDetails(key)} />
                <span className="combat-list-meta">
                  <b>{attack.bonus || "+0"}</b> to hit, <b>{attack.damage || "no damage"}</b>
                  {attack.range ? `, ${attack.range}` : ""}
                </span>
                <span className="combat-list-actions">
                  <button type="button" className="btn" onClick={() => dice.current?.rollD20(parseModifier(attack.bonus || "+0"), attack.name + " — to hit")}>
                    Roll to hit
                  </button>
                  <button type="button" className="btn" onClick={() => dice.current?.rollDamage(attack.damage || "0", attack.name + " — damage")}>
                    Roll damage
                  </button>
                </span>
                {details && openDetails.has(key) ? <CombatDetails id={`details-${key}`} content={details} /> : null}
              </li>
              );
            })}
          </ul>
        ) : (
          <p className="text-[var(--ink-dim)]">No attacks yet. Equip a weapon from Gear in Chronicle and it shows up here.</p>
        )}
      </section>

      {slots.length || castable.length ? (
        <section className="combat-block" aria-labelledby="combat-spells">
          <h2 id="combat-spells">Spells</h2>
          {live.spellAbility ? (
            <p className="mb-3 flex flex-wrap items-center gap-x-5 gap-y-1 text-sm text-[var(--ink-dim)]">
              <span>Spell attack <b className="font-[family-name:var(--font-mono)] text-[var(--ink)]">{live.spellAttack}</b></span>
              <span>Save DC <b className="font-[family-name:var(--font-mono)] text-[var(--ink)]">{live.spellSaveDc}</b></span>
              {live.spellAttack ? (
                <button type="button" className="btn" onClick={() => dice.current?.rollD20(parseModifier(live.spellAttack || "+0"), "Spell attack")}>
                  Roll spell attack
                </button>
              ) : null}
            </p>
          ) : null}
          {renderSlots(false)}
          {castable.length ? (
            <ul className="combat-list mt-3">
              {castable.map(({ card, i, prepared }) => {
                // Typed numbers win; the library or loaded sources fill in what the card leaves empty.
                const lookedUp = librarySpell(library, card.name || "") || (content ? findSpell(content, card.name || "") : srdSpells?.get((card.name || "").trim().toLowerCase()));
                const storedLevel = Math.max(0, Math.floor(Number(card.level) || 0));
                const level = storedLevel > 0 ? storedLevel : prepared ? lookedUp?.level ?? 0 : 0;
                const derived = derivedSpellRoll(sheet, card, Number(sheet.vitals.prof) || 0, live.spellAbility, live.level);
                const bonus = card.bonus || derived?.bonus || "";
                const damage = card.damage || derived?.damage || "";
                const freeLeft = (card.free || 0) - (card.freeUsed || 0);
                const details = spellDetails(card);
                const key = `spell-${prepared ? "p" : "c"}-${i}`;
                return (
                  <li key={key}>
                    <CombatName name={card.name} detailsId={`details-${key}`} hasDetails={!!details} open={openDetails.has(key)} onToggle={() => toggleDetails(key)} />
                    <span className="combat-list-meta">
                      {level === 0 ? "Cantrip" : `${ordinal(level)} level`}
                      {bonus ? <>, <b>{bonus}</b> to hit</> : null}
                      {damage ? <>, <b>{damage}</b></> : null}
                      {freeLeft > 0 ? ", free cast left" : ""}
                    </span>
                    <span className="combat-list-actions">
                      {prepared && level > 0 && isOwner ? (
                        <button type="button" className="btn btn-primary" onClick={() => castPrepared(i, level)}>
                          {freeLeft > 0 ? "Cast free" : "Cast"}
                        </button>
                      ) : null}
                      {bonus ? (
                        <button type="button" className="btn" onClick={() => dice.current?.rollD20(parseModifier(bonus), card.name + " — to hit")}>
                          Roll to hit
                        </button>
                      ) : null}
                      {damage ? (
                        <button type="button" className="btn" onClick={() => dice.current?.rollDamage(damage, card.name + " — damage")}>
                          Roll damage
                        </button>
                      ) : null}
                    </span>
                    {details && openDetails.has(key) ? <CombatDetails id={`details-${key}`} content={details} /> : null}
                  </li>
                );
              })}
            </ul>
          ) : null}
        </section>
      ) : null}

      <section className="combat-block" aria-labelledby="combat-rolls">
        <h2 id="combat-rolls">Saves and checks</h2>
        <div className="roll-chips">
          {quickRolls.map((r) => (
            <button key={r.label} type="button" className="roll-chip" onClick={() => dice.current?.rollD20(parseModifier(r.value), r.label)}>
              <span>{r.label}</span>
              <b>{r.value}</b>
            </button>
          ))}
        </div>
        <div className="roll-chips mt-2">
          {skillRolls.map((r) => (
            <button key={r.label} type="button" className="roll-chip" onClick={() => dice.current?.rollD20(parseModifier(r.value), r.label)}>
              <span>{r.label}</span>
              <b>{r.value}</b>
            </button>
          ))}
        </div>
      </section>
    </main>
  );


  return (
    <MotionPage className="sheet-prose">
      <nav className={`sheet-bar ${headerGone ? "is-compact" : ""}`} aria-label="Sheet">
        <Link href={`/session/?id=${payload.sessionId}`} className="btn btn-quiet sheet-back">
          ← {payload.sessionName}
        </Link>
        {headerGone ? (
          <p className="sheet-mini" aria-hidden="true">
            <span className="display-name sheet-mini-name">{state.charName}</span>
            <span>HP <b className={hpPct <= 25 ? "text-[var(--danger)]" : ""}>{state.vitals.hpCur}/{state.vitals.hpMax}</b></span>
            <span>AC <b>{state.vitals.ac}</b></span>
          </p>
        ) : null}
        <div className="flex items-center gap-2">
          <span
            className={`text-xs ${rollError ? "text-[var(--danger)]" : "sheet-save text-[var(--ink-dim)]"}`}
            role={rollError ? "status" : undefined}
          >
            {rollError || saveLabel}
          </span>
          <button
            type="button"
            className={`btn ${mode === "table" ? "btn-primary" : ""}`}
            onClick={() => showMode(mode === "table" ? "chronicle" : "table")}
          >
            {mode === "table" ? "Chronicle" : "At the table"}
          </button>
          <ThemeMenu compact />
          <Menu label="More" panelClassName="sheet-more">
            <Link href="/compendium/" className="btn">
              Compendium
            </Link>
            <Link href="/glossary/" className="btn">
              Glossary
            </Link>
            {isOwner ? (
              <button
                type="button"
                className="btn"
                data-menu-close
                onClick={async () => {
                  const opening = !historyOpen;
                  setHistoryOpen(opening);
                  if (!opening) return;
                  const v = await api<{ versions: { id: number; savedAt: string }[] }>(`/api/characters/${charId}/versions`);
                  setVersions(v.versions);
                }}
              >
                History
              </button>
            ) : null}
            <button
              type="button"
              className="btn"
              data-menu-close
              onClick={() => {
                const blob = new Blob([JSON.stringify(state, null, 2)], { type: "application/json" });
                const url = URL.createObjectURL(blob);
                const a = document.createElement("a");
                a.href = url;
                a.download = (state.charName || "character").replace(/[^a-z0-9]+/gi, "-").toLowerCase() + ".json";
                a.click();
                URL.revokeObjectURL(url);
              }}
            >
              Export JSON
            </button>
            {isOwner && sessions.length ? (
              <span className="sheet-move">
                <span className="label">Move to another session</span>
                <select
                  className="field-input" aria-label="Session to move to"
                  value={moveTo}
                  onChange={(e) => setMoveTo(e.target.value)}
                >
                  <option value="">Choose a session</option>
                  {sessions.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  className="btn"
                  onClick={async () => {
                    if (!moveTo) return;
                    const name = sessions.find((s) => String(s.id) === moveTo)?.name || "";
                    if (!window.confirm(`Move this character to "${name}"? Members of its current session will no longer be able to see it.`))
                      return;
                    try {
                      await api(`/api/characters/${charId}/move`, {
                        method: "PUT",
                        body: JSON.stringify({ targetSessionId: moveTo }),
                      });
                      router.push(`/session/?id=${moveTo}`);
                    } catch (err) {
                      window.alert(err instanceof ApiError ? err.message : "Could not move.");
                    }
                  }}
                >
                  Move
                </button>
              </span>
            ) : null}
          </Menu>
        </div>
      </nav>

      {!isOwner ? (
        <div className="text-center py-2 border-b border-[var(--veil)] text-sm text-[var(--ink-dim)] bg-[var(--bg-raised)]">
          Viewing {payload.ownerName}&apos;s character — read only
        </div>
      ) : null}

      {historyOpen ? (
        <div className="max-w-[760px] mx-auto px-6 py-4 border-b border-[var(--hairline)] bg-[var(--bg-raised)]">
          <div className="text-sm font-semibold text-[var(--accent-dim)] mb-2">
            Version history
          </div>
          {versions.length === 0 ? (
            <p className="italic text-[var(--ink-dim)] text-sm">
              No earlier checkpoints yet — one gets saved automatically the first time you make an edit, and roughly every 10 minutes of active editing after that.
            </p>
          ) : (
            versions.map((v) => (
              <div key={v.id} className="flex justify-between items-center py-2 border-b border-dotted border-[var(--hairline)] text-sm">
                <span>{new Date(v.savedAt + "Z").toLocaleString()}</span>
                <button
                  type="button"
                  className="btn"
                  onClick={async () => {
                    if (
                      !window.confirm(
                        "Restore the character to this earlier version? Your current state will itself be saved as a checkpoint first, so this can be undone.",
                      )
                    )
                      return;
                    const restored = await api<{ data: CharacterData }>(
                      `/api/characters/${charId}/versions/${v.id}/restore`,
                      { method: "POST" },
                    );
                    gearTouched.current = false;
                    showLoadedSheet(restored.data);
                    try {
                      const fresh = await api<CharacterPayload>(`/api/characters/${charId}`);
                      updatedAtRef.current = fresh.updatedAt;
                    } catch {
                      updatedAtRef.current = "";
                    }
                    setHistoryOpen(false);
                    setSaveLabel("saved");
                  }}
                >
                  Restore
                </button>
              </div>
            ))
          )}
        </div>
      ) : null}

      {mode === "table" ? tableView : (<>
      <header ref={headerRef} className="text-center pt-10 pb-6 px-6 relative">
        <div className="overflow-hidden">
        <h1 className="display-name text-[clamp(2rem,5vw,2.75rem)]">
          <CaretEditable
            as="span"
            className="inline-block min-w-[200px] outline-none"
            editable={isOwner}
            ariaLabel="Character name"
            value={state.charName}
            onValue={(next) => patch((d) => { d.charName = next; })}
          />
        </h1>
        <CaretEditable
          as="div"
          className="mt-2 italic text-[var(--ink-dim)] text-lg outline-none"
          editable={isOwner}
          ariaLabel="Character subtitle"
          html
          value={state.subtitle}
          onValue={(next) => patch((d) => { d.subtitle = next; })}
        />
        </div>
        {headerSummary.length ? (
          <p className="sheet-header-summary text-[var(--ink-dim)]">{headerSummary.join(" · ")}</p>
        ) : null}
        {/* No stored level: owners get a field to set it, viewers see nothing rather than an empty label. */}
        {isOwner || shownLevel != null ? (
        <div className="mx-auto mt-4 flex max-w-[1120px] flex-wrap items-center justify-center gap-3">
          <label
            className="inline-flex items-center gap-2 text-sm font-semibold text-[var(--accent-dim)]"
            title={LEVEL_TIP}
          >
            Level
            <LevelField level={shownLevel} disabled={!isOwner} onCommit={commitLevel} />
          </label>
        </div>
        ) : null}
        {levelJumpNote ? <p className="mx-auto mt-3 max-w-[640px] text-center text-sm text-[var(--ink-dim)]">{levelJumpNote}</p> : null}
        <ClassChoicePanel
          data={state}
          isOwner={isOwner}
          showGaps={!levelGuide}
          library={library}
          content={content}
          onPatch={patch}
          onBeginLevelOne={() => {
            patch((draft) => {
              draft.vitals.level = 1;
              if (typeof draft.level === "number") draft.level = 1;
            });
            setLevelJumpNote("");
            setLevelGuide({ from: 0, to: 1 });
          }}
        />
        {levelGuide && isOwner ? (
          <LevelGuide
            key={`${levelGuide.from}-${levelGuide.to}`}
            data={state}
            from={levelGuide.from}
            to={levelGuide.to}
            onPatch={patch}
            onClose={() => setLevelGuide(null)}
            library={library}
            content={content}
          />
        ) : null}
        <div className="combat-strip-scroll">
        <div className="combat-strip">
          <Vital
            label="AC"
            disabled={!isOwner}
            value={state.vitals.ac}
            onChange={(n) => patch((d) => { d.vitals.ac = n; d.vitals.acOverride = true; })}
            auto={state.vitals.acOverride !== true}
            autoTitle={`Armor class from worn armor, shield, and Dexterity: ${live.ac}`}
            onAuto={isOwner ? (on) => patch((d) => { d.vitals.acOverride = !on; }) : undefined}
          />
          <div className="combat-cell">
            <div className="font-[family-name:var(--font-mono)] flex items-center justify-center text-[2rem] leading-none">
              <CaretInput className="w-14 text-center ghost-input" type="text" inputMode="numeric" disabled={!isOwner} aria-label="Current HP" value={state.vitals.hpCur} onValue={(raw) => patch((d) => { d.vitals.hpCur = Number(raw) || 0; })} />
              <span className="text-[var(--ink-dim)]">/</span>
              <CaretInput className="w-14 text-center ghost-input" type="text" inputMode="numeric" disabled={!isOwner} aria-label="Max HP" value={state.vitals.hpMax} onValue={(raw) => patch((d) => { d.vitals.hpMax = Number(raw) || 0; })} />
            </div>
            <div className="hp-fill" aria-hidden="true">
              <span style={{ width: `${Math.max(0, Math.min(100, state.vitals.hpMax > 0 ? (state.vitals.hpCur / state.vitals.hpMax) * 100 : 0))}%` }} />
            </div>
            <div className="text-sm font-semibold text-[var(--accent-dim)]">HP</div>
            <label className="auto-toggle">
              Temp
              <CaretInput className="ml-1 w-8 text-center ghost-input font-[family-name:var(--font-mono)]" type="text" inputMode="numeric" disabled={!isOwner} aria-label="Temporary HP" value={state.vitals.tempHp ?? 0} onValue={(raw) => patch((d) => { d.vitals.tempHp = Math.max(0, Math.floor(Number(raw) || 0)); })} />
            </label>
          </div>
          <Vital label="Speed" disabled={!isOwner} value={state.vitals.speed} onChange={(n) => patch((d) => { d.vitals.speed = n; })} />
          <div className="combat-cell">
            <CaretInput
              className="font-[family-name:var(--font-mono)] text-center ghost-input w-14 text-2xl"
              disabled={!isOwner || initIsAuto(state.vitals)}
              aria-label="Initiative"
              value={initIsAuto(state.vitals) ? derivedInit(state.abilities) : state.vitals.init}
              onValue={(raw) => patch((d) => { d.vitals.init = raw; })}
            />
            <div className="text-sm font-semibold text-[var(--accent-dim)]">Init</div>
            {isOwner ? (
              <label className="check-label mt-1">
                <input
                  type="checkbox"
                  className="mr-1"
                  checked={initIsAuto(state.vitals)}
                  onChange={(e) =>
                    patch((d) => {
                      d.vitals.initOverride = !e.target.checked;
                      if (e.target.checked) d.vitals.init = derivedInit(d.abilities);
                    })
                  }
                />
                Auto
              </label>
            ) : null}
          </div>
          <Vital
            label="Prof"
            disabled={!isOwner}
            value={state.vitals.prof}
            onChange={(n) => patch((d) => { d.vitals.prof = n; d.vitals.profOverride = true; })}
            auto={live.proficiency != null ? state.vitals.profOverride !== true : undefined}
            autoTitle={live.proficiency != null ? `Proficiency from the class table at this level: +${live.proficiency}` : undefined}
            onAuto={isOwner && live.proficiency != null ? (on) => patch((d) => { d.vitals.profOverride = !on; }) : undefined}
          />
        </div>
        </div>
        {isOwner ? (
          <PlayRow
            live={live}
            onHp={(amount) => patch((d) => { applyHpChange(d.vitals, amount); })}
            onSpend={(name, delta) => patch((d) => { spendResource(d, name, delta); })}
            onShortRest={() => patch((d) => { takeShortRest(d); })}
            onLongRest={() => {
              if (!window.confirm("Take a Long Rest? Hit points, slots, and limited uses come back, and one level of Exhaustion is removed.")) return;
              patch((d) => { takeLongRest(d); });
            }}
          />
        ) : live.resources.length ? (
          <div className="play-row">
            {live.resources.map((counter) => (
              <span key={counter.name} className="counter">{counter.name} {counter.max - counter.used}/{counter.max}</span>
            ))}
          </div>
        ) : null}
        <ConditionPicker
          value={state.vitals.conditions || ""}
          disabled={!isOwner}
          onToggle={(name) => patch((d) => { d.vitals.conditions = toggleCondition(d.vitals.conditions, name); })}
          onExhaustion={(level) => patch((d) => { d.vitals.conditions = setExhaustionLevel(d.vitals.conditions, level); })}
          onRemoveOther={(token) => patch((d) => { d.vitals.conditions = removeOtherCondition(d.vitals.conditions, token); })}
        />
      </header>

      <main className="mx-auto max-w-[1120px] px-6 pb-24">
        <nav className="sheet-switches" aria-label="Sheet panels">
          {PANEL_LABELS.map(({ id, label }) => (
            <a
              key={id}
              href={`#${id}`}
              className={`btn ${page === id ? "btn-primary" : ""}`}
              aria-current={page === id ? "true" : undefined}
              onClick={(event) => {
                event.preventDefault();
                showPanel(id);
              }}
            >
              {label}
            </a>
          ))}
        </nav>
        <div className="book-stage">
        {page === "vitals" ? (
        <section id="vitals" className="book-page py-4">
          <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-lg font-semibold text-[var(--ink)]">Body & Bearing</h2>
            {isOwner ? (
              <button
                type="button"
                className={`btn ${editingVitals ? "btn-primary" : ""}`}
                aria-pressed={editingVitals}
                onClick={() => setEditingVitals((on) => !on)}
              >
                {editingVitals ? "Done editing" : "Edit scores and skills"}
              </button>
            ) : null}
          </div>
          <div className="vitals-board">
          <div className="ability-rail">
            {state.abilities.map((a, i) => {
              const m = mod(a.score);
              const saveVal = m + (a.save ? Number(state.vitals.prof) : 0);
              return (
                <div key={a.key} className="stat-tile surface">
                  <div className="stat-tile-key">{a.key}</div>
                  <div className="stat-tile-mod">{fmtMod(m)}</div>
                  {editingVitals ? (
                    <CaretInput
                      className="field-input stat-tile-score-input"
                      type="text"
                      inputMode="numeric"
                      aria-label={`${a.key} score`}
                      value={a.score}
                      onValue={(raw) => patch((d) => {
                        const previous = d.abilities.map((ability) => ({ key: ability.key, score: ability.score }));
                        d.abilities[i].score = Number(raw) || 0;
                        syncAutomaticTotals(d, previous);
                      })}
                    />
                  ) : (
                    <div className="stat-tile-score" aria-label={`${a.key} score ${a.score}`}>{a.score}</div>
                  )}
                  <div className="stat-tile-actions">
                    <button type="button" className="btn btn-compact" onClick={() => dice.current?.rollD20(m, a.key)} aria-label={`Roll ${a.key} check, ${fmtMod(m)}`}>
                      Check
                    </button>
                    <button
                      type="button"
                      className="btn btn-compact"
                      onClick={() => dice.current?.rollD20(saveVal, a.key + " Save")}
                      aria-label={`Roll ${a.key} save, ${fmtMod(saveVal)}${a.save ? ", proficient" : ""}`}
                    >
                      <span className={`prof-dot ${a.save ? "is-on" : ""}`} aria-hidden="true" />
                      Save {fmtMod(saveVal)}
                    </button>
                  </div>
                  {editingVitals ? (
                    <label className="check-label mt-1 justify-center">
                      <input
                        type="checkbox"
                        checked={!!a.save}
                        onChange={() => patch((d) => { d.abilities[i].save = !d.abilities[i].save; })}
                      />
                      Save proficiency
                    </label>
                  ) : null}
                </div>
              );
            })}
          </div>
          <div className="vitals-main">
              <div className="mb-2 flex flex-wrap items-baseline justify-between gap-2">
                <h3 className="text-[var(--ink)]">Skills</h3>
                {!editingVitals ? (
                  <p className="flex items-center gap-1.5 text-sm text-[var(--ink-dim)]">
                    <span className="prof-dot is-on" aria-hidden="true" /> Proficient. Tap a skill to roll it.
                  </p>
                ) : null}
              </div>
              <div className="skill-columns">
              {state.skills.map((sk, i) => {
                const auto = skillIsAuto(sk);
                const shown = shownSkillModifier(state.abilities, state.vitals.prof, sk);
                if (!editingVitals) {
                  return (
                    <button
                      key={i}
                      type="button"
                      className="skill-roll"
                      onClick={() => dice.current?.rollD20(parseModifier(shown), sk.name)}
                      aria-label={`Roll ${sk.name || "skill"}, ${shown}${sk.proficient ? ", proficient" : ""}`}
                    >
                      <span className={`prof-dot ${sk.proficient ? "is-on" : ""}`} aria-hidden="true" />
                      <span className="skill-roll-name">{sk.name || "Unnamed skill"}</span>
                      <span className="skill-roll-mod">{shown}</span>
                    </button>
                  );
                }
                return (
                <div key={i} className="skill-row">
                  <div className="skill-name">
                  <AutocompleteInput
                    value={sk.name}
                    options={SKILL_LIST}
                    className="ghost-input w-full"
                    ariaLabel={sk.name ? `${sk.name} skill` : "Skill name"}
                    onChange={(v) => patch((d) => { d.skills[i].name = v; })}
                  />
                  </div>
                  <label className="check-label">
                    <input
                      type="checkbox"
                      checked={!!sk.proficient}
                      onChange={(e) => patch((d) => { d.skills[i].proficient = e.target.checked; })}
                    />
                    Prof
                  </label>
                  <CaretInput
                    className="w-12 text-right font-[family-name:var(--font-mono)] ghost-input"
                    disabled={auto}
                    aria-label={`${sk.name} bonus`}
                    value={shown}
                    onValue={(raw) => patch((d) => { d.skills[i].val = raw; })}
                  />
                  <label className="check-label" title="Follows your ability score and proficiency">
                    <input
                      type="checkbox"
                      checked={auto}
                      onChange={(e) =>
                        patch((d) => {
                          d.skills[i].override = !e.target.checked;
                          if (e.target.checked) d.skills[i].val = derivedSkillVal(d.abilities, d.vitals.prof, d.skills[i]);
                        })
                      }
                    />
                    Auto
                  </label>
                  <button type="button" className="remove-x" aria-label={`Remove ${sk.name}`} onClick={() => patch((d) => { d.skills.splice(i, 1); })}>
                    ×
                  </button>
                </div>
                );
              })}
              </div>
              {isOwner && editingVitals ? (
                <button type="button" className="btn w-full mt-2 border-dashed" onClick={() => patch((d) => { d.skills.push({ name: "New Skill", val: "+0", proficient: false, override: false }); })}>
                  + Add skill
                </button>
              ) : null}
              <h3 className="text-[var(--ink)] mt-8 mb-2">Languages</h3>
              {state.languages.map((lang, i) => (
                <div key={i} className="flex items-center gap-2 py-1 border-b border-dotted border-[var(--hairline)]">
                  <AutocompleteInput
                    value={lang}
                    options={LANGUAGE_LIST}
                    ariaLabel={`Language ${i + 1}`}
                    onChange={(v) => patch((d) => { d.languages[i] = v; })}
                  />
                  {isOwner ? (
                    <button type="button" className="remove-x" aria-label={`Remove ${lang}`} onClick={() => patch((d) => { d.languages.splice(i, 1); })}>
                      ×
                    </button>
                  ) : null}
                </div>
              ))}
              {isOwner ? (
                <button type="button" className="btn w-full mt-2 border-dashed" onClick={() => patch((d) => { d.languages.push("New Language"); })}>
                  + Add language
                </button>
              ) : null}
          <h3 className="text-[var(--ink)] mt-8 mb-3">Traits & Features</h3>
          {state.traits.map((t, i) => (
            <div key={i} className="mb-4 pl-4 border-l-2 border-[var(--veil)] relative">
              {isOwner ? (
                <button type="button" className="remove-x absolute top-0 right-0" aria-label={`Remove ${t.title || "trait"}`} onClick={() => patch((d) => { d.traits.splice(i, 1); })}>
                  ×
                </button>
              ) : null}
              <CaretEditable
                as="div"
                className="text-[var(--ink)] outline-none"
                editable={isOwner}
                ariaLabel="Trait title"
                value={t.title}
                onValue={(next) => patch((d) => { d.traits[i].title = next; })}
              />
              <CaretEditable
                as="p"
                className="m-0 mt-1 text-[var(--ink-dim)] outline-none"
                editable={isOwner}
                ariaLabel="Trait description"
                value={t.body}
                onValue={(next) => patch((d) => { d.traits[i].body = next; })}
              />
              {traitTip(t.title, t.body, library)}
            </div>
          ))}
          {isOwner ? (
            <button type="button" className="btn w-full border-dashed" onClick={() => patch((d) => { d.traits.push({ title: "New Trait", body: "" }); })}>
              + Add trait
            </button>
          ) : null}
          </div>
          </div>
        </section>
        ) : null}

        {page === "attacks" ? (
        <section id="attacks" className="book-page py-4">
          <h2 className="mb-2 text-lg font-semibold text-[var(--ink)]">Attacks</h2>
          <p className="mb-6 text-sm text-[var(--ink-dim)]">Equipped weapons appear here and follow your scores and proficiency. Untick Auto on a row to type your own numbers.</p>
          {(state.attacks || []).map((attack, index) => ({ attack, index })).map(({ attack, index }) => (
            <AttackRow
              key={index}
              attack={{
                name: attack?.name || "",
                bonus: attack?.bonus || "",
                damage: attack?.damage || "",
                range: attack?.range || "",
              }}
              auto={(srdEquipment(beyondLookupName(attack?.name || "", "item") || attack?.name || "") || srdEquipment(attack?.name || ""))?.kind === "weapon" ? attack?.override !== true : null}
              tip={weaponTip(attack?.name || "", library, content)}
              isOwner={isOwner}
              onChange={(next) => patch((d) => {
                d.attacks = d.attacks || [];
                const previous = d.attacks[index];
                const typedNumbers = previous && (next.bonus !== previous.bonus || next.damage !== previous.damage);
                const renamed = previous && next.name !== previous.name;
                d.attacks[index] = {
                  ...previous,
                  ...next,
                  ...(typedNumbers ? { override: true } : {}),
                  ...(renamed ? { fromGear: false } : {}),
                };
              })}
              onAuto={(on) => patch((d) => {
                const row = d.attacks?.[index];
                if (row) row.override = !on;
              })}
              onRemove={() => patch((d) => { d.attacks = d.attacks || []; d.attacks.splice(index, 1); })}
              onHit={() => dice.current?.rollD20(parseModifier(attack?.bonus || "+0"), (attack?.name || "Attack") + " — to hit")}
              onDmg={() => dice.current?.rollDamage(attack?.damage || "0", (attack?.name || "Attack") + " — damage")}
            />
          ))}
          {isOwner ? (
            <button type="button" className="btn w-full border-dashed" onClick={() => patch((d) => { d.attacks = Array.isArray(d.attacks) ? d.attacks : []; d.attacks.push({ name: "New Attack", bonus: "+0", damage: "1d6", range: "" }); })}>
              + Add attack
            </button>
          ) : null}
        </section>
        ) : null}

        {page === "spells" ? (
        <section id="spells" className="book-page py-4">
          <h2 className="mb-2 text-lg font-semibold text-[var(--ink)]">Spells & Slots</h2>
          {live.spellAbility ? (
            <p className="mb-4 flex flex-wrap items-center gap-x-5 gap-y-1 text-sm text-[var(--ink-dim)]">
              <span>Spellcasting {ABILITY_LABEL[live.spellAbility]}</span>
              <span>Spell attack <b className="font-[family-name:var(--font-mono)] text-[var(--ink)]">{live.spellAttack}</b></span>
              <span>Save DC <b className="font-[family-name:var(--font-mono)] text-[var(--ink)]">{live.spellSaveDc}</b></span>
              {live.spellAttack ? (
                <button type="button" className="btn btn-compact" onClick={() => dice.current?.rollD20(parseModifier(live.spellAttack || "+0"), "Spell attack")}>
                  Roll spell attack
                </button>
              ) : null}
            </p>
          ) : null}
          {live.slotTotals && isOwner ? (
            <label className="mb-3 block text-sm text-[var(--ink-dim)]">
              <input
                type="checkbox"
                className="mr-1"
                checked={state.vitals.slotsOverride !== true}
                onChange={(e) => patch((d) => { d.vitals.slotsOverride = !e.target.checked; })}
              />
              Slot totals follow the class table for level {live.level}
            </label>
          ) : null}
          {renderSlots(isOwner)}
          {isOwner ? (
            <button
              type="button"
              className="btn w-full border-dashed mt-2"
              onClick={() =>
                patch((d) => {
                  d.vitals.slotsOverride = true;
                  const current = d.slots as typeof slots;
                  const nextLevel = current.length ? Math.max(...current.map((t) => t.level)) + 1 : 1;
                  current.push({ level: nextLevel, total: 0, used: 0 });
                })
              }
            >
              + Add spell level tier
            </button>
          ) : null}
          <h3 className="text-[var(--ink)] mt-6 mb-3">Cantrips</h3>
          <SpellGrid
            items={state.cantrips}
            isOwner={isOwner}
            tipFor={spellTip}
            placeholderFor={spellPlaceholder}
            autoFor={spellAuto}
            onAuto={(i, on) => patch((d) => { const card = d.cantrips[i]; if (card) card.override = !on; })}
            onChange={(i, field, value) => patch((d) => { editSpellCard(d.cantrips[i], field, value); })}
            onRemove={(i) => patch((d) => { d.cantrips.splice(i, 1); })}
            onHit={(i) => {
              const spell = state.cantrips[i];
              if (!spell) return;
              dice.current?.rollD20(parseModifier(spell.bonus || "+0"), spell.name + " — to hit");
            }}
            onDmg={(i) => {
              const spell = state.cantrips[i];
              if (!spell) return;
              dice.current?.rollDamage(spell.damage || "0", spell.name + " — damage");
            }}
          />
          {isOwner ? (
            <button type="button" className="btn w-full border-dashed" onClick={() => patch((d) => { d.cantrips = Array.isArray(d.cantrips) ? d.cantrips : []; d.cantrips.push({ name: "New Cantrip", tag: "Custom", info: "", bonus: "+0", damage: "", level: 0, free: 0, freeUsed: 0 }); })}>
              + Add cantrip
            </button>
          ) : null}
          <h3 className="text-[var(--ink)] mt-8 mb-3">Prepared / Known Spells</h3>
          <SpellGrid
            items={state.prepared}
            isOwner={isOwner}
            tipFor={spellTip}
            placeholderFor={spellPlaceholder}
            autoFor={spellAuto}
            onAuto={(i, on) => patch((d) => { const card = d.prepared[i]; if (card) card.override = !on; })}
            onChange={(i, field, value) => patch((d) => { editSpellCard(d.prepared[i], field, value); })}
            onRemove={(i) => patch((d) => { d.prepared.splice(i, 1); })}
            onHit={(i) => {
              const spell = state.prepared[i];
              if (!spell) return;
              dice.current?.rollD20(parseModifier(spell.bonus || "+0"), spell.name + " — to hit");
            }}
            onDmg={(i) => {
              const spell = state.prepared[i];
              if (!spell) return;
              dice.current?.rollDamage(spell.damage || "0", spell.name + " — damage");
            }}
            onCast={(i) => castPrepared(i)}
            onRestoreFree={(i) => patch((d) => { const spell = d.prepared[i]; if (spell) spell.freeUsed = 0; })}
          />
          {isOwner ? (
            <button type="button" className="btn w-full border-dashed" onClick={() => patch((d) => { d.prepared = Array.isArray(d.prepared) ? d.prepared : []; d.prepared.push({ name: "New Spell", tag: "Custom", info: "", bonus: "+0", damage: "", level: 1, free: 0, freeUsed: 0 }); })}>
              + Add spell
            </button>
          ) : null}
        </section>
        ) : null}

        {page === "gear" ? (
        <section id="gear" className="book-page py-4">
          <h2 className="text-lg font-semibold text-[var(--ink)] mb-6">What I Carry</h2>
          <GearBag
            gear={state.gear}
            isOwner={isOwner}
            library={library}
            rulesItems={content?.items || []}
            onChange={(next) => {
              gearTouched.current = true;
              patch((d) => {
                d.gear = next;
              });
            }}
            onCatalog={(catalog: GearCatalog) => {
              gearCatalogRef.current = catalog;
              setState((prev) => {
                if (!prev || gearTouched.current) return prev;
                const nextGear = applyCatalogToGear(prev.gear, catalog);
                if (JSON.stringify(prev.gear) === JSON.stringify(nextGear)) return prev;
                return { ...prev, gear: nextGear };
              });
            }}
          />
          <div className="mt-4 inline-flex items-center gap-2 rounded border border-[var(--hairline)] bg-[var(--surface)] px-3 py-1 font-[family-name:var(--font-mono)]">
            GP
            <CaretInput className="w-16 text-right ghost-input" type="text" inputMode="numeric" disabled={!isOwner} aria-label="Gold" value={state.vitals.gold} onValue={(raw) => patch((d) => { d.vitals.gold = Number(raw) || 0; })} />
          </div>
        </section>
        ) : null}

        {page === "story" ? (
        <section id="story" className="book-page py-4">
          <h2 className="text-lg font-semibold text-[var(--ink)] mb-6">Notes from the Journal</h2>
          <div className="grid md:grid-cols-2 gap-x-8 gap-y-4 mb-8">
            {(["trait", "ideal", "bond", "flaw"] as const).map((k) => (
              <div key={k}>
                <div className="mb-1 text-sm font-semibold capitalize text-[var(--accent-dim)]">
                  {k}
                </div>
                <CaretEditable
                  as="p"
                  className="m-0 text-[var(--ink-dim)] outline-none"
                  editable={isOwner}
                  ariaLabel={k}
                  value={state.quad[k]}
                  onValue={(next) => patch((d) => { d.quad[k] = next; })}
                />
              </div>
            ))}
          </div>
          <CaretEditable
            as="div"
            className="journal-prose outline-none"
            editable={isOwner}
            ariaLabel="Backstory"
            html
            value={state.backstoryHTML}
            onValue={(next) => patch((d) => { d.backstoryHTML = next; })}
          />
        </section>
        ) : null}
        </div>
      </main>
      </>)}
      <DiceTray handleRef={dice} onRoll={announceRoll} />
    </MotionPage>
  );
}

type CombatDetailsContent = {
  /** One line such as "1st-level evocation" or "Simple melee weapon". */
  kind: string;
  /** Label and value; an empty label shows the value alone. */
  rows: [string, string][];
  body: string;
};

/** A row's name on the combat screen. With details to show, it is the button that opens them. */
function CombatName({
  name,
  detailsId,
  hasDetails,
  open,
  onToggle,
}: {
  name: string;
  detailsId: string;
  hasDetails: boolean;
  open: boolean;
  onToggle: () => void;
}) {
  if (!hasDetails) return <span className="combat-list-name">{name}</span>;
  return (
    <button type="button" className="combat-list-name combat-name-toggle" aria-expanded={open} aria-controls={detailsId} onClick={onToggle}>
      <span>{name}</span>
      <span className="combat-name-hint">{open ? "Hide details" : "Details"}</span>
    </button>
  );
}

/** Rules text under a combat row, so a player never has to leave the screen to look a spell up. */
function CombatDetails({ id, content }: { id: string; content: CombatDetailsContent }) {
  const paragraphs = rulesParagraphs(content.body);
  return (
    <div id={id} className="combat-details">
      {content.kind ? <p className="combat-details-kind">{content.kind}</p> : null}
      {content.rows.length ? (
        <dl className="combat-details-facts">
          {content.rows.map(([label, value], i) =>
            label ? (
              <div key={i}>
                <dt>{label}</dt>
                <dd>{value}</dd>
              </div>
            ) : (
              <div key={i}>
                <dd>{value}</dd>
              </div>
            ),
          )}
        </dl>
      ) : null}
      {paragraphs.map((text, i) => (
        <p key={i}>{text}</p>
      ))}
    </div>
  );
}

function Vital({
  label,
  value,
  onChange,
  disabled,
  auto,
  autoTitle,
  onAuto,
}: {
  label: string;
  value: number;
  onChange: (n: number) => void;
  disabled: boolean;
  /** Undefined when the value has no formula. */
  auto?: boolean;
  autoTitle?: string;
  onAuto?: (on: boolean) => void;
}) {
  return (
    <div className="combat-cell" title={auto ? autoTitle : undefined}>
      <CaretInput
        className="font-[family-name:var(--font-mono)] text-center ghost-input w-14 text-2xl"
        type="text"
        inputMode="numeric"
        disabled={disabled || auto === true}
        aria-label={label}
        value={value}
        onValue={(raw) => onChange(Number(raw) || 0)}
      />
      <div className="text-sm font-semibold text-[var(--accent-dim)]">{label}</div>
      {auto !== undefined && onAuto ? (
        <label className="auto-toggle" title={autoTitle}>
          <input type="checkbox" className="mr-1" checked={auto} onChange={(e) => onAuto(e.target.checked)} />
          Auto
        </label>
      ) : null}
    </div>
  );
}

/**
 * Damage and healing by an amount. Temporary hit points absorb damage first (applyHpChange).
 * With no amount typed, the buttons move focus to the field rather than sitting disabled.
 * `quick` adds one-tap amounts for the combat screen.
 */
function HpChange({ onHp, quick = false, idPrefix }: { onHp: (amount: number) => void; quick?: boolean; idPrefix: string }) {
  const [amount, setAmount] = useState("");
  const field = useRef<HTMLInputElement>(null);
  const value = Math.max(0, Math.floor(Number(amount) || 0));
  function apply(sign: 1 | -1, fixed?: number) {
    const n = fixed ?? value;
    if (n <= 0) {
      field.current?.focus();
      return;
    }
    onHp(sign * n);
    setAmount("");
  }
  return (
    <div className={`hp-change ${quick ? "is-large" : ""}`} role="group" aria-labelledby={`${idPrefix}-label`}>
      <label id={`${idPrefix}-label`} htmlFor={`${idPrefix}-amount`} className="hp-change-label">
        Change HP by
      </label>
      <input
        ref={field}
        id={`${idPrefix}-amount`}
        className="field-input hp-change-amount"
        type="text"
        inputMode="numeric"
        placeholder="0"
        value={amount}
        onChange={(e) => setAmount(e.target.value.replace(/[^\d]/g, ""))}
        onKeyDown={(e) => {
          if (e.key === "Enter") apply(-1);
        }}
      />
      <button type="button" className="btn hp-damage" onClick={() => apply(-1)} title="Temporary hit points are spent first">
        Damage
      </button>
      <button type="button" className="btn hp-heal" onClick={() => apply(1)} title="Healing stops at your maximum">
        Heal
      </button>
      {quick ? (
        <span className="hp-quick" aria-label="Quick amounts">
          {[1, 5, 10].map((n) => (
            <button key={n} type="button" className="btn btn-quiet" onClick={() => setAmount(String(n))} aria-label={`Set amount to ${n}`}>
              {n}
            </button>
          ))}
        </span>
      ) : null}
    </div>
  );
}

function PlayRow({
  live,
  onHp,
  onSpend,
  onShortRest,
  onLongRest,
  showHp = true,
}: {
  live: DerivedCombat;
  onHp: (amount: number) => void;
  onSpend: (name: string, delta: number) => void;
  onShortRest: () => void;
  onLongRest: () => void;
  /** The combat screen has its own, larger HP control. */
  showHp?: boolean;
}) {
  return (
    <div className="play-row">
      {showHp ? <HpChange onHp={onHp} idPrefix="sheet-hp" /> : null}
      {live.resources.map((counter) => (
        <span key={counter.name} className="counter">
          {counter.name}
          {Array.from({ length: counter.max }).map((_, i) => {
            const spent = i < counter.used;
            return (
              <button
                key={i}
                type="button"
                className={`resource-pip ${spent ? "" : "is-full"}`}
                aria-label={`${counter.name} ${i + 1} ${spent ? "spent" : "available"}`}
                onClick={() => onSpend(counter.name, spent ? -1 : 1)}
              />
            );
          })}
        </span>
      ))}
      <button type="button" className="btn btn-compact" onClick={onShortRest} title="Pact slots, Focus Points, and one use of Rage, Channel Divinity, Wild Shape, or Second Wind">
        Short rest
      </button>
      <button type="button" className="btn btn-compact" onClick={onLongRest}>
        Long rest
      </button>
    </div>
  );
}

function traitTip(title: string, body: string, library: LibraryEntry[]) {
  const lookupName = beyondLookupName(title, "feature") || title;
  const fromLibrary = libraryFeature(library, lookupName) || libraryFeature(library, title);
  if (fromLibrary) {
    return <RulesTip content={{ title, facts: ["This table"], body: fromLibrary.description }} />;
  }
  const href = dndBeyondSearchUrl("feature", title);
  if (!href) return null;
  return <RulesTip content={{ title, facts: [], body, href, hrefLabel: "Look it up on D&D Beyond" }} />;
}

function weaponTip(name: string, library: LibraryEntry[], content: LoadedContent | null): RulesTipContent | null {
  const lookupName = beyondLookupName(name, "item") || name;
  const fromLibrary = libraryItem(library, lookupName) || libraryItem(library, name);
  if (fromLibrary) {
    const facts = [fromLibrary.type, fromLibrary.rarity, fromLibrary.requiresAttunement ? "Requires attunement" : "", fromLibrary.source].filter(Boolean);
    return { title: fromLibrary.name, facts, body: fromLibrary.description };
  }
  const fromContent = content ? findItem(content, lookupName) || findItem(content, name) : undefined;
  if (fromContent) {
    const facts = [fromContent.type, fromContent.rarity, fromContent.requiresAttunement ? "Requires attunement" : "", sourceLabel(fromContent.source)].filter(Boolean);
    return { title: fromContent.name, facts, body: fromContent.description };
  }
  const entry = srdEquipment(lookupName) || srdEquipment(name);
  if (entry && entry.kind === "weapon") {
    const facts = [`${entry.category} ${entry.range.toLowerCase()} weapon`, entry.damage, entry.properties, entry.mastery ? `Mastery: ${entry.mastery}` : ""].filter(Boolean);
    return { title: entry.name, facts, body: entry.description || "" };
  }
  const href = dndBeyondSearchUrl("item", name);
  if (!href) return null;
  return { title: name, facts: [], body: "", href, hrefLabel: "Look it up on D&D Beyond" };
}

function AttackRow({
  attack,
  auto,
  tip,
  isOwner,
  onChange,
  onAuto,
  onRemove,
  onHit,
  onDmg,
}: {
  attack: Attack;
  /** Null when the row is not an SRD weapon, so there is no formula to follow. */
  auto: boolean | null;
  tip: RulesTipContent | null;
  isOwner: boolean;
  onChange: (a: Attack) => void;
  onAuto: (on: boolean) => void;
  onRemove: () => void;
  onHit: () => void;
  onDmg: () => void;
}) {
  const locked = !isOwner || auto === true;
  return (
    <div className="surface p-4 mb-3 relative">
      {isOwner ? (
        <button type="button" className="absolute top-1 right-2" onClick={onRemove}>
          ×
        </button>
      ) : null}
      <div className="flex items-center gap-2 w-[calc(100%-1.5rem)]">
        <AutocompleteInput
          value={attack.name}
          options={WEAPON_LIST}
          className="ghost-input border-b border-dotted border-[var(--hairline)] w-full"
          onChange={(v) => onChange({ ...attack, name: v })}
        />
        <RulesTip content={tip} />
      </div>
      <div className="flex flex-wrap items-center gap-2 mt-2">
        <CaretInput className="w-12 text-center font-[family-name:var(--font-mono)] ghost-input" disabled={locked} value={attack.bonus} onValue={(raw) => onChange({ ...attack, bonus: raw })} title="To-hit bonus" aria-label="Attack bonus" />
        <CaretInput className="w-20 text-center font-[family-name:var(--font-mono)] ghost-input" disabled={locked} value={attack.damage} onValue={(raw) => onChange({ ...attack, damage: raw })} title="Damage dice" aria-label="Attack damage" />
        {auto != null && isOwner ? (
          <label className="check-label" title="To-hit and damage follow your ability scores and proficiency">
            <input type="checkbox" className="mr-1" checked={auto} onChange={(e) => onAuto(e.target.checked)} />
            Auto
          </label>
        ) : null}
        <CaretInput className="flex-1 min-w-[7rem] ghost-input border-b border-dotted border-[var(--hairline)] text-sm text-[var(--ink-dim)]" disabled={!isOwner} placeholder="Range / properties" value={attack.range || ""} onValue={(raw) => onChange({ ...attack, range: raw })} aria-label="Attack range" />
        <button type="button" className="btn btn-compact" onClick={onHit}>
          Hit
        </button>
        <button type="button" className="btn btn-compact" onClick={onDmg}>
          Dmg
        </button>
      </div>
    </div>
  );
}

/** Beam count lives in the card notes ("1 beam", "2 beams"), the same prefix the rules engine writes. */
function beamsNotedOn(card: SpellCard | undefined): number | null {
  const match = /^(\d+) beams?\b/i.exec((card?.info || "").trim());
  if (!match) return null;
  const count = Number(match[1]);
  return count > 0 ? count : null;
}

function spellDamageTitle(card: SpellCard | undefined): string {
  if ((card?.level || 0) !== 0) return "Damage dice";
  if (!/^eldritch blast$/i.test((card?.name || "").trim())) {
    return "Damage dice. Cantrips add a die at levels 5, 11, and 17.";
  }
  const beams = beamsNotedOn(card);
  if (beams === 1) return "Damage dice. 1 separate beam that deals 1d10.";
  if (beams != null) return `Damage dice. ${beams} separate beams that each deal 1d10.`;
  return "Damage dice. Separate beams that each deal 1d10.";
}

/** Typing a to-hit or damage on a card turns its formula off, so the next edit does not overwrite it. */
function editSpellCard(card: SpellCard | undefined, field: keyof SpellCard, value: string) {
  if (!card) return;
  if (field === "level") card.level = Math.max(0, Math.floor(Number(value) || 0));
  else if (field === "name" || field === "tag" || field === "info") card[field] = value;
  else if (field === "bonus" || field === "damage") {
    card[field] = value;
    card.override = true;
  }
}

function SpellGrid({
  items,
  isOwner,
  tipFor,
  placeholderFor,
  autoFor,
  onAuto,
  onChange,
  onRemove,
  onHit,
  onDmg,
  onCast,
  onRestoreFree,
}: {
  items: SpellCard[];
  isOwner: boolean;
  tipFor: (card: SpellCard) => RulesTipContent | null;
  placeholderFor: (card: SpellCard) => string;
  /** Null when the spell has no known roll to follow. */
  autoFor: (card: SpellCard) => boolean | null;
  onAuto: (i: number, on: boolean) => void;
  onChange: (i: number, field: keyof SpellCard, value: string) => void;
  onRemove: (i: number) => void;
  onHit: (i: number) => void;
  onDmg: (i: number) => void;
  onCast?: (i: number) => void;
  onRestoreFree?: (i: number) => void;
}) {
  return (
    <div className="grid grid-cols-[repeat(auto-fill,minmax(240px,1fr))] gap-3 mb-3">
      {(Array.isArray(items) ? items : []).map((s, i) => {
        const auto = autoFor(s);
        const locked = !isOwner || auto === true;
        return (
        <div key={i} className="surface p-3 relative">
          {isOwner ? (
            <button type="button" className="remove-x absolute top-1 right-1" aria-label={`Remove ${s?.name || "spell"}`} onClick={() => onRemove(i)}>
              ×
            </button>
          ) : null}
          <div className="flex items-center gap-2 w-[calc(100%-1.5rem)]">
            <CaretInput
              className="ghost-input w-full"
              disabled={!isOwner}
              aria-label="Spell name"
              value={s?.name ?? ""}
              onValue={(raw) => onChange(i, "name", raw)}
            />
            <RulesTip content={tipFor(s)} />
          </div>
          <CaretInput
            className="font-[family-name:var(--font-mono)] text-sm font-semibold text-[var(--ink-dim)] ghost-input w-full"
            disabled={!isOwner}
            aria-label="Spell source"
            value={s?.tag ?? ""}
            onValue={(raw) => onChange(i, "tag", raw)}
          />
          <CaretInput
            className="text-sm text-[var(--ink-dim)] mt-1 ghost-input w-full"
            disabled={!isOwner}
            aria-label="Spell notes"
            placeholder={isOwner ? placeholderFor(s) : ""}
            value={s?.info ?? ""}
            onValue={(raw) => onChange(i, "info", raw)}
          />
          <div className="spell-stats">
            <label className="spell-stat">
              <span>Level</span>
            <CaretInput
              className="w-10 text-center font-[family-name:var(--font-mono)] ghost-input"
              disabled={!isOwner}
              type="text"
              inputMode="numeric"
              aria-label="Spell level"
              title="Spell level. 0 is a cantrip and does not use a slot."
              value={s?.level ?? 0}
              onValue={(raw) => onChange(i, "level", raw)}
            />
            </label>
            <label className="spell-stat">
              <span>To hit</span>
            <CaretInput
              className="w-12 text-center font-[family-name:var(--font-mono)] ghost-input"
              disabled={locked}
              aria-label="Spell to-hit"
              title="To-hit bonus"
              value={s?.bonus ?? ""}
              placeholder="—"
              onValue={(raw) => onChange(i, "bonus", raw)}
            />
            </label>
            <label className="spell-stat">
              <span>Damage</span>
            <CaretInput
              className="w-16 text-center font-[family-name:var(--font-mono)] ghost-input"
              disabled={locked}
              aria-label="Spell damage"
              title={spellDamageTitle(s)}
              value={s?.damage ?? ""}
              placeholder="—"
              onValue={(raw) => onChange(i, "damage", raw)}
            />
            </label>
            {auto != null && isOwner ? (
              <label className="check-label" title="To-hit and damage follow your spellcasting ability, proficiency, and level">
                <input type="checkbox" className="mr-1" checked={auto} onChange={(e) => onAuto(i, e.target.checked)} />
                Auto
              </label>
            ) : null}
          </div>
          <div className="flex flex-wrap items-center gap-1.5 mt-2">
            <button type="button" className="btn btn-compact" onClick={() => onHit(i)}>
              Roll to hit
            </button>
            <button type="button" className="btn btn-compact" onClick={() => onDmg(i)}>
              Roll damage
            </button>
            {(s?.level || 0) > 0 && onCast ? (
              <button type="button" className="btn btn-compact" onClick={() => onCast(i)}>
                {(s.free || 0) - (s.freeUsed || 0) > 0 ? "Free" : "Cast"}
              </button>
            ) : null}
          </div>
          {(s?.free || 0) > 0 && (s.freeUsed || 0) > 0 && onRestoreFree ? (
            <button type="button" className="btn btn-compact mt-1" onClick={() => onRestoreFree(i)}>
              Free again
            </button>
          ) : null}
        </div>
        );
      })}
    </div>
  );
}

function writeEditable(el: HTMLElement, value: string, html: boolean) {
  if (html) {
    if (el.innerHTML !== (value || "")) el.innerHTML = value || "";
  } else if ((el.textContent || "") !== (value || "")) {
    el.textContent = value || "";
  }
}

function CaretEditable({
  as: Tag,
  value,
  html = false,
  editable,
  className,
  ariaLabel,
  onValue,
}: {
  as: "span" | "div" | "p";
  value: string;
  html?: boolean;
  editable: boolean;
  className?: string;
  ariaLabel?: string;
  onValue: (next: string) => void;
}) {
  const ref = useRef<HTMLElement | null>(null);
  const focused = useRef(false);
  const valueRef = useRef(value);
  valueRef.current = value;

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el || focused.current) return;
    writeEditable(el, value, html);
  }, [value, html]);

  return createElement(Tag, {
    ref: (node: HTMLElement | null) => {
      ref.current = node;
    },
    className,
    contentEditable: editable,
    suppressContentEditableWarning: true,
    role: "textbox",
    "aria-label": ariaLabel,
    onFocus: () => {
      focused.current = true;
    },
    onBlur: () => {
      focused.current = false;
      const el = ref.current;
      if (el) writeEditable(el, valueRef.current, html);
    },
    onInput: (event: FormEvent<HTMLElement>) => {
      if (!editable) return;
      const el = event.currentTarget;
      onValue(html ? el.innerHTML : el.textContent || "");
    },
  });
}

function CaretInput({
  value,
  onValue,
  onFocus,
  onBlur,
  ...rest
}: Omit<InputHTMLAttributes<HTMLInputElement>, "value" | "defaultValue" | "onChange"> & {
  value: string | number;
  onValue: (raw: string) => void;
}) {
  const ref = useRef<HTMLInputElement>(null);
  const focused = useRef(false);
  const valueRef = useRef(value);
  valueRef.current = value;
  const shown = value == null ? "" : String(value);

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el || focused.current) return;
    if (el.value !== shown) el.value = shown;
  }, [shown]);

  return (
    <input
      {...rest}
      ref={ref}
      defaultValue={shown}
      onFocus={(event) => {
        focused.current = true;
        onFocus?.(event);
      }}
      onBlur={(event) => {
        focused.current = false;
        const next = valueRef.current == null ? "" : String(valueRef.current);
        if (event.currentTarget.value !== next) event.currentTarget.value = next;
        onBlur?.(event);
      }}
      onChange={(event) => onValue(event.target.value)}
    />
  );
}

function LevelField({
  level,
  disabled,
  onCommit,
}: {
  level: number | null;
  disabled: boolean;
  onCommit: (n: number) => void;
}) {
  const ref = useRef<HTMLInputElement>(null);
  const focused = useRef(false);
  const levelRef = useRef(level);
  levelRef.current = level;

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el || focused.current) return;
    const next = level == null ? "" : String(level);
    if (el.value !== next) el.value = next;
  }, [level]);

  function commitFrom(raw: string) {
    const n = Math.floor(Number(raw));
    if (!Number.isFinite(n) || n < 1) {
      const el = ref.current;
      if (el) el.value = levelRef.current == null ? "" : String(levelRef.current);
      return;
    }
    onCommit(Math.min(20, n));
  }

  return (
    <input
      ref={ref}
      className="w-12 text-center font-[family-name:var(--font-mono)] text-base normal-case tracking-normal text-[var(--ink)] ghost-input border-b border-[var(--accent-dim)] placeholder:text-[var(--ink-dim)] placeholder:font-[family-name:var(--font-sans)] placeholder:text-sm"
      type="text"
      inputMode="numeric"
      disabled={disabled}
      aria-label="Level"
      placeholder={disabled ? "" : "Set"}
      title={LEVEL_TIP}
      defaultValue={level ?? ""}
      onFocus={(event) => {
        focused.current = true;
        event.currentTarget.select();
      }}
      onBlur={(event) => {
        focused.current = false;
        commitFrom(event.target.value);
      }}
      onKeyDown={(event) => {
        if (event.key === "Enter") event.currentTarget.blur();
      }}
    />
  );
}

