"use client";

import { useEffect, useState } from "react";
import { ApiError, api } from "@/lib/api";
import { loadOpen5eIndex, type Open5eIndex } from "@/lib/content";

type Props = {
  sessionId: string;
  sources: string[];
  canEdit: boolean;
  onSaved: (sources: string[]) => void;
};

export function SourcePanel({ sessionId, sources, canEdit, onSaved }: Props) {
  const [index, setIndex] = useState<Open5eIndex | null>(null);
  const [draft, setDraft] = useState<string[]>(sources);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  const savedSources = sources.join("\0");

  useEffect(() => {
    setDraft(savedSources ? savedSources.split("\0") : []);
  }, [savedSources]);

  useEffect(() => {
    loadOpen5eIndex()
      .then(setIndex)
      .catch((err: unknown) => {
        console.error("Could not load the rules source list", { message: err instanceof Error ? err.message : String(err) });
        setError("Could not load the source list.");
      });
  }, []);

  async function save() {
    setSaving(true);
    setError("");
    try {
      const data = await api<{ contentSources: string[] }>(`/api/sessions/${sessionId}/sources`, {
        method: "PATCH",
        body: JSON.stringify({ sources: draft }),
      });
      onSaved(data.contentSources);
    } catch (err) {
      console.error("Could not save table sources", { sessionId, message: err instanceof Error ? err.message : String(err) });
      setError(err instanceof ApiError ? err.message : "Could not save those sources.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <section className="surface mt-6 p-5">
      <h3 className="mb-2 font-semibold">Rules sources</h3>
      <p className="mb-3 text-sm text-[var(--ink-dim)]">
        This table always uses the SRD 5.2.1. A GM can switch on other openly licensed books. Campaign library entries stay private to this table.
      </p>
      <label className="flex items-center gap-2 text-sm">
        <input type="checkbox" checked readOnly />
        SRD 5.2.1 · 2024
      </label>
      {index?.sources.map((source) => {
        const checked = draft.includes(source.key);
        return (
          <label key={source.key} className="mt-1 flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={checked}
              disabled={!canEdit}
              onChange={(event) => {
                setDraft((current) =>
                  event.target.checked ? [...current, source.key] : current.filter((key) => key !== source.key),
                );
              }}
            />
            {source.name} · {source.edition}
            <span className="text-[var(--ink-dim)]">{source.publisher}</span>
          </label>
        );
      })}
      {canEdit ? (
        <button type="button" className="btn mt-3" disabled={saving} onClick={() => void save()}>
          Save sources
        </button>
      ) : null}
      {error ? <p className="mt-2 text-sm text-[var(--danger)]">{error}</p> : null}
    </section>
  );
}
