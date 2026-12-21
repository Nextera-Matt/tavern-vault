"use client";

import { useEffect, useState, type FormEvent } from "react";
import { ApiError, api } from "@/lib/api";
import { refetchOnReconnect } from "@/lib/sse";
import {
  LIBRARY_KINDS,
  loadLibrary,
  type LibraryEntry,
  type LibraryFeature,
  type LibraryItem,
  type LibraryKind,
  type LibrarySpell,
  type LibrarySubclass,
} from "@/lib/library";
import type { StatBlock } from "@/lib/monsters";
import type { SessionSummary } from "@/lib/types";

const KIND_LABEL: Record<LibraryKind, string> = {
  spell: "Spell",
  item: "Item",
  monster: "Monster",
  subclass: "Subclass",
  feature: "Feature",
};

type SpellDraft = LibrarySpell;
type ItemDraft = LibraryItem;
type MonsterDraft = {
  meta: string;
  ac: string;
  hp: string;
  hpDice: string;
  speed: string;
  cr: string;
  str: string;
  dex: string;
  con: string;
  int: string;
  wis: string;
  cha: string;
  traits: string;
  actions: string;
};
type SubclassDraft = { className: string; description: string; features: string };
type FeatureDraft = { className: string; level: string; description: string };

function emptySpell(): SpellDraft {
  return { level: 1, school: "", castingTime: "", range: "", components: "", duration: "", classes: [], description: "" };
}

function emptyItem(): ItemDraft {
  return { type: "", rarity: "", requiresAttunement: false, description: "" };
}

function emptyMonster(): MonsterDraft {
  return {
    meta: "",
    ac: "10",
    hp: "10",
    hpDice: "",
    speed: "30 ft.",
    cr: "",
    str: "10",
    dex: "10",
    con: "10",
    int: "10",
    wis: "10",
    cha: "10",
    traits: "",
    actions: "",
  };
}

function linesToEntries(text: string): { name: string; text: string }[] {
  return text
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => {
      const split = line.indexOf(":");
      if (split <= 0) return { name: "", text: line };
      return { name: line.slice(0, split).trim(), text: line.slice(split + 1).trim() };
    });
}

function entriesToLines(entries: { name: string; text: string }[] | undefined): string {
  if (!entries) return "";
  return entries.map((entry) => (entry.name ? `${entry.name}: ${entry.text}` : entry.text)).join("\n");
}

function featuresToLines(features: { level: number; name: string; description: string }[]): string {
  return features.map((feature) => `${feature.level} | ${feature.name} | ${feature.description}`).join("\n");
}

function linesToFeatures(text: string): { level: number; name: string; description: string }[] {
  return text
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => {
      const [levelText, name, ...rest] = line.split("|").map((part) => part.trim());
      return { level: Number(levelText), name: name || "", description: rest.join(" | ") };
    });
}

export function LibraryPanel({
  sessionId,
  isGm,
  meId,
}: {
  sessionId: string;
  isGm: boolean;
  meId: number | null;
}) {
  const [entries, setEntries] = useState<LibraryEntry[]>([]);
  const [kind, setKind] = useState<LibraryKind>("spell");
  const [name, setName] = useState("");
  const [spell, setSpell] = useState<SpellDraft>(emptySpell);
  const [item, setItem] = useState<ItemDraft>(emptyItem);
  const [monster, setMonster] = useState<MonsterDraft>(emptyMonster);
  const [subclass, setSubclass] = useState<SubclassDraft>({ className: "", description: "", features: "" });
  const [feature, setFeature] = useState<FeatureDraft>({ className: "", level: "", description: "" });
  const [editingId, setEditingId] = useState<number | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [gmTables, setGmTables] = useState<SessionSummary[]>([]);
  const [copyFrom, setCopyFrom] = useState("");
  const [copyIds, setCopyIds] = useState<number[]>([]);
  const [sourceEntries, setSourceEntries] = useState<LibraryEntry[]>([]);

  async function reload() {
    const next = await loadLibrary(sessionId);
    setEntries(next);
  }

  useEffect(() => {
    let cancelled = false;
    loadLibrary(sessionId)
      .then((next) => {
        if (!cancelled) setEntries(next);
      })
      .catch((err: unknown) => {
        console.error("Could not load the campaign library", { sessionId, message: err instanceof Error ? err.message : String(err) });
        if (!cancelled) setError(err instanceof ApiError ? err.message : "Could not load the library.");
      });
    const source = new EventSource(`/api/sessions/${sessionId}/events`);
    refetchOnReconnect(source, () => {
      void loadLibrary(sessionId)
        .then((next) => {
          if (!cancelled) setEntries(next);
        })
        .catch((err: unknown) => {
          console.error("Could not refresh the campaign library", { sessionId, message: err instanceof Error ? err.message : String(err) });
        });
    });
    function refresh() {
      void loadLibrary(sessionId)
        .then((next) => {
          if (!cancelled) setEntries(next);
        })
        .catch((err: unknown) => {
          console.error("Could not refresh the campaign library", { sessionId, message: err instanceof Error ? err.message : String(err) });
        });
    }
    source.addEventListener("library", refresh);
    source.addEventListener("library-removed", refresh);
    source.addEventListener("library-cleared", refresh);
    return () => {
      cancelled = true;
      source.close();
    };
  }, [sessionId]);

  useEffect(() => {
    if (!isGm) return;
    api<{ sessions: SessionSummary[] }>("/api/sessions")
      .then((data) => setGmTables(data.sessions.filter((session) => session.isAdmin && String(session.id) !== sessionId)))
      .catch((err: unknown) => {
        console.error("Could not list tables for library copy", { sessionId, message: err instanceof Error ? err.message : String(err) });
      });
  }, [isGm, sessionId]);

  useEffect(() => {
    if (!copyFrom) {
      setSourceEntries([]);
      setCopyIds([]);
      return;
    }
    loadLibrary(copyFrom)
      .then((next) => {
        setSourceEntries(next);
        setCopyIds([]);
      })
      .catch((err: unknown) => {
        console.error("Could not load the other table's library", { sessionId: copyFrom, message: err instanceof Error ? err.message : String(err) });
        setError(err instanceof ApiError ? err.message : "Could not load that table's library.");
      });
  }, [copyFrom]);

  function resetForm() {
    setEditingId(null);
    setName("");
    setSpell(emptySpell());
    setItem(emptyItem());
    setMonster(emptyMonster());
    setSubclass({ className: "", description: "", features: "" });
    setFeature({ className: "", level: "", description: "" });
  }

  function startEdit(entry: LibraryEntry) {
    setEditingId(entry.id);
    setKind(entry.kind);
    setName(entry.name);
    if (entry.kind === "spell" && entry.data && "castingTime" in entry.data) setSpell(entry.data);
    if (entry.kind === "item" && entry.data && "rarity" in entry.data) setItem(entry.data as LibraryItem);
    if (entry.kind === "monster" && entry.data && "ac" in entry.data) {
      const block = entry.data as StatBlock;
      setMonster({
        meta: block.meta,
        ac: String(block.ac),
        hp: String(block.hp),
        hpDice: block.hpDice,
        speed: block.speed,
        cr: block.cr,
        str: String(block.abilities.str),
        dex: String(block.abilities.dex),
        con: String(block.abilities.con),
        int: String(block.abilities.int),
        wis: String(block.abilities.wis),
        cha: String(block.abilities.cha),
        traits: entriesToLines(block.traits),
        actions: entriesToLines(block.actions),
      });
    }
    if (entry.kind === "subclass" && entry.data && "features" in entry.data) {
      const data = entry.data as LibrarySubclass;
      setSubclass({ className: data.className, description: data.description, features: featuresToLines(data.features) });
    }
    if (entry.kind === "feature" && entry.data && "description" in entry.data && !("features" in entry.data)) {
      const data = entry.data as LibraryFeature;
      setFeature({ className: data.className, level: data.level == null ? "" : String(data.level), description: data.description });
    }
  }

  function payload(): { kind: LibraryKind; name: string; data: unknown } {
    if (kind === "spell") {
      return {
        kind,
        name,
        data: { ...spell, classes: spell.classes },
      };
    }
    if (kind === "item") return { kind, name, data: item };
    if (kind === "monster") {
      return {
        kind,
        name,
        data: {
          name,
          meta: monster.meta,
          ac: Number(monster.ac),
          hp: Number(monster.hp),
          hpDice: monster.hpDice,
          speed: monster.speed,
          initiative: 0,
          abilities: {
            str: Number(monster.str),
            dex: Number(monster.dex),
            con: Number(monster.con),
            int: Number(monster.int),
            wis: Number(monster.wis),
            cha: Number(monster.cha),
          },
          saves: null,
          skills: "",
          senses: "",
          darkvision: 0,
          languages: "",
          cr: monster.cr,
          traits: linesToEntries(monster.traits),
          actions: linesToEntries(monster.actions),
          bonusActions: [],
          reactions: [],
          legendary: [],
        },
      };
    }
    if (kind === "subclass") {
      return { kind, name, data: { className: subclass.className, description: subclass.description, features: linesToFeatures(subclass.features) } };
    }
    return { kind, name, data: { className: feature.className, level: feature.level, description: feature.description } };
  }

  async function save(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    try {
      const body = JSON.stringify(payload());
      if (editingId) {
        await api(`/api/sessions/${sessionId}/library/${editingId}`, { method: "PUT", body });
      } else {
        await api(`/api/sessions/${sessionId}/library`, { method: "POST", body });
      }
      resetForm();
      await reload();
      setError("");
    } catch (err) {
      console.error("Could not save a library entry", { sessionId, editingId, message: err instanceof Error ? err.message : String(err) });
      setError(err instanceof ApiError ? err.message : "Could not save that entry.");
    } finally {
      setBusy(false);
    }
  }

  async function remove(entry: LibraryEntry) {
    if (!window.confirm(`Remove ${entry.name} from this table's library?`)) return;
    try {
      await api(`/api/sessions/${sessionId}/library/${entry.id}`, { method: "DELETE" });
      if (editingId === entry.id) resetForm();
      await reload();
      setError("");
    } catch (err) {
      console.error("Could not remove a library entry", { sessionId, entryId: entry.id, message: err instanceof Error ? err.message : String(err) });
      setError(err instanceof ApiError ? err.message : "Could not remove that entry.");
    }
  }

  async function copySelected() {
    if (!copyFrom || copyIds.length === 0) return;
    setBusy(true);
    try {
      await api(`/api/sessions/${sessionId}/library/copy`, {
        method: "POST",
        body: JSON.stringify({ fromSessionId: Number(copyFrom), entryIds: copyIds }),
      });
      await reload();
      setCopyIds([]);
      setError("");
    } catch (err) {
      console.error("Could not copy library entries", { sessionId, fromSessionId: copyFrom, message: err instanceof Error ? err.message : String(err) });
      setError(err instanceof ApiError ? err.message : "Could not copy those entries.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="surface mt-10 p-5">
      <h2 className="mb-2 font-semibold">Library</h2>
      <p className="mb-4 text-sm text-[var(--ink-dim)]">
        Add only content you have the right to use. This table alone can see it.
      </p>
      {error ? <p className="mb-3 text-sm text-[var(--danger)]">{error}</p> : null}

      <form className="grid gap-3" onSubmit={(event) => void save(event)}>
        <div className="flex flex-wrap gap-2">
          {LIBRARY_KINDS.map((itemKind) => (
            <button
              key={itemKind}
              type="button"
              className={`btn ${kind === itemKind ? "btn-primary" : ""}`}
              onClick={() => setKind(itemKind)}
            >
              {KIND_LABEL[itemKind]}
            </button>
          ))}
        </div>
        <label className="text-sm">
          Name
          <input className="field-input mt-1 w-full" value={name} onChange={(event) => setName(event.target.value)} maxLength={80} required />
        </label>
        {kind === "spell" ? <SpellFields value={spell} onChange={setSpell} /> : null}
        {kind === "item" ? <ItemFields value={item} onChange={setItem} /> : null}
        {kind === "monster" ? <MonsterFields value={monster} onChange={setMonster} /> : null}
        {kind === "subclass" ? <SubclassFields value={subclass} onChange={setSubclass} /> : null}
        {kind === "feature" ? <FeatureFields value={feature} onChange={setFeature} /> : null}
        <div className="flex flex-wrap gap-2">
          <button type="submit" className="btn btn-primary" disabled={busy}>
            {editingId ? "Save entry" : "Add to library"}
          </button>
          {editingId ? (
            <button type="button" className="btn" onClick={resetForm}>
              Cancel
            </button>
          ) : null}
        </div>
      </form>

      <ul className="mt-6">
        {entries.length === 0 ? <li className="text-sm italic text-[var(--ink-dim)]">No library entries yet.</li> : null}
        {entries.map((entry) => (
          <li key={entry.id} className="flex flex-wrap items-center justify-between gap-2 border-b border-dotted border-[var(--hairline)] py-2 text-sm">
            <span>
              <span className="font-medium">{entry.name}</span>
              <span className="ml-2 text-[var(--ink-dim)]">{KIND_LABEL[entry.kind]}</span>
              {entry.authorName ? <span className="ml-2 text-[var(--ink-dim)]">by {entry.authorName}</span> : null}
            </span>
            {entry.canEdit || (meId != null && entry.authorId === meId) ? (
              <span className="flex gap-2">
                <button type="button" className="btn" onClick={() => startEdit(entry)}>
                  Edit
                </button>
                <button type="button" className="btn" onClick={() => void remove(entry)}>
                  Remove
                </button>
              </span>
            ) : null}
          </li>
        ))}
      </ul>

      {isGm && gmTables.length > 0 ? (
        <div className="mt-6 border-t border-[var(--hairline)] pt-4">
          <h3 className="mb-2 font-semibold">Copy from another table</h3>
          <select className="theme-switch mb-3 w-full max-w-md" value={copyFrom} onChange={(event) => setCopyFrom(event.target.value)}>
            <option value="">Choose a table you GM</option>
            {gmTables.map((table) => (
              <option key={table.id} value={table.id}>
                {table.name}
              </option>
            ))}
          </select>
          {sourceEntries.map((entry) => (
            <label key={entry.id} className="flex items-center gap-2 py-1 text-sm">
              <input
                type="checkbox"
                checked={copyIds.includes(entry.id)}
                onChange={(event) => {
                  setCopyIds((current) => (event.target.checked ? [...current, entry.id] : current.filter((id) => id !== entry.id)));
                }}
              />
              {entry.name} · {KIND_LABEL[entry.kind]}
            </label>
          ))}
          <button type="button" className="btn mt-3" disabled={busy || copyIds.length === 0} onClick={() => void copySelected()}>
            Copy selected entries here
          </button>
        </div>
      ) : null}
    </section>
  );
}

function SpellFields({ value, onChange }: { value: SpellDraft; onChange: (next: SpellDraft) => void }) {
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      <label className="text-sm">
        Level
        <input className="field-input mt-1 w-full" type="number" min={0} max={9} value={value.level} onChange={(event) => onChange({ ...value, level: Number(event.target.value) })} />
      </label>
      <label className="text-sm">
        School
        <input className="field-input mt-1 w-full" value={value.school} onChange={(event) => onChange({ ...value, school: event.target.value })} />
      </label>
      <label className="text-sm">
        Casting time
        <input className="field-input mt-1 w-full" value={value.castingTime} onChange={(event) => onChange({ ...value, castingTime: event.target.value })} />
      </label>
      <label className="text-sm">
        Range
        <input className="field-input mt-1 w-full" value={value.range} onChange={(event) => onChange({ ...value, range: event.target.value })} />
      </label>
      <label className="text-sm">
        Components
        <input className="field-input mt-1 w-full" value={value.components} onChange={(event) => onChange({ ...value, components: event.target.value })} />
      </label>
      <label className="text-sm">
        Duration
        <input className="field-input mt-1 w-full" value={value.duration} onChange={(event) => onChange({ ...value, duration: event.target.value })} />
      </label>
      <label className="text-sm sm:col-span-2">
        Description
        <textarea className="field-input mt-1 min-h-28 w-full" value={value.description} onChange={(event) => onChange({ ...value, description: event.target.value })} required />
      </label>
    </div>
  );
}

function ItemFields({ value, onChange }: { value: ItemDraft; onChange: (next: ItemDraft) => void }) {
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      <label className="text-sm">
        Type
        <input className="field-input mt-1 w-full" value={value.type} onChange={(event) => onChange({ ...value, type: event.target.value })} />
      </label>
      <label className="text-sm">
        Rarity
        <input className="field-input mt-1 w-full" value={value.rarity} onChange={(event) => onChange({ ...value, rarity: event.target.value })} />
      </label>
      <label className="flex items-center gap-2 text-sm sm:col-span-2">
        <input type="checkbox" checked={value.requiresAttunement} onChange={(event) => onChange({ ...value, requiresAttunement: event.target.checked })} />
        Requires attunement
      </label>
      <label className="text-sm sm:col-span-2">
        Description
        <textarea className="field-input mt-1 min-h-28 w-full" value={value.description} onChange={(event) => onChange({ ...value, description: event.target.value })} required />
      </label>
    </div>
  );
}

function MonsterFields({ value, onChange }: { value: MonsterDraft; onChange: (next: MonsterDraft) => void }) {
  return (
    <div className="grid gap-3 sm:grid-cols-3">
      <label className="text-sm sm:col-span-3">
        Type line
        <input className="field-input mt-1 w-full" value={value.meta} onChange={(event) => onChange({ ...value, meta: event.target.value })} placeholder="Medium humanoid, neutral" />
      </label>
      <label className="text-sm">AC<input className="field-input mt-1 w-full" value={value.ac} onChange={(event) => onChange({ ...value, ac: event.target.value })} /></label>
      <label className="text-sm">HP<input className="field-input mt-1 w-full" value={value.hp} onChange={(event) => onChange({ ...value, hp: event.target.value })} /></label>
      <label className="text-sm">HP dice<input className="field-input mt-1 w-full" value={value.hpDice} onChange={(event) => onChange({ ...value, hpDice: event.target.value })} /></label>
      <label className="text-sm">Speed<input className="field-input mt-1 w-full" value={value.speed} onChange={(event) => onChange({ ...value, speed: event.target.value })} /></label>
      <label className="text-sm">CR<input className="field-input mt-1 w-full" value={value.cr} onChange={(event) => onChange({ ...value, cr: event.target.value })} /></label>
      {(["str", "dex", "con", "int", "wis", "cha"] as const).map((ability) => (
        <label key={ability} className="text-sm uppercase">
          {ability}
          <input className="field-input mt-1 w-full" value={value[ability]} onChange={(event) => onChange({ ...value, [ability]: event.target.value })} />
        </label>
      ))}
      <label className="text-sm sm:col-span-3">
        Traits, one per line as Name: text
        <textarea className="field-input mt-1 min-h-20 w-full" value={value.traits} onChange={(event) => onChange({ ...value, traits: event.target.value })} />
      </label>
      <label className="text-sm sm:col-span-3">
        Actions, one per line as Name: text
        <textarea className="field-input mt-1 min-h-20 w-full" value={value.actions} onChange={(event) => onChange({ ...value, actions: event.target.value })} />
      </label>
    </div>
  );
}

function SubclassFields({ value, onChange }: { value: SubclassDraft; onChange: (next: SubclassDraft) => void }) {
  return (
    <div className="grid gap-3">
      <label className="text-sm">
        Class
        <input className="field-input mt-1 w-full" value={value.className} onChange={(event) => onChange({ ...value, className: event.target.value })} />
      </label>
      <label className="text-sm">
        Description
        <textarea className="field-input mt-1 min-h-24 w-full" value={value.description} onChange={(event) => onChange({ ...value, description: event.target.value })} />
      </label>
      <label className="text-sm">
        Features, one per line as Level | Name | Description
        <textarea className="field-input mt-1 min-h-24 w-full" value={value.features} onChange={(event) => onChange({ ...value, features: event.target.value })} />
      </label>
    </div>
  );
}

function FeatureFields({ value, onChange }: { value: FeatureDraft; onChange: (next: FeatureDraft) => void }) {
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      <label className="text-sm">
        Class
        <input className="field-input mt-1 w-full" value={value.className} onChange={(event) => onChange({ ...value, className: event.target.value })} />
      </label>
      <label className="text-sm">
        Level
        <input className="field-input mt-1 w-full" value={value.level} onChange={(event) => onChange({ ...value, level: event.target.value })} />
      </label>
      <label className="text-sm sm:col-span-2">
        Description
        <textarea className="field-input mt-1 min-h-28 w-full" value={value.description} onChange={(event) => onChange({ ...value, description: event.target.value })} required />
      </label>
    </div>
  );
}
