"use client";

import { useEffect, useMemo, useState } from "react";

import type { RecordingScript } from "@/lib/scripts";
import type { VoiceMeta } from "@/lib/voices";

import { Recorder, type RecorderValue } from "./recorder";
import { Button, Field, Input, Modal, Textarea } from "./ui";

const LANGUAGES = [
  "English",
  "Chinese",
  "French",
  "German",
  "Russian",
  "Italian",
  "Spanish",
  "Portuguese",
  "Japanese",
  "Korean",
];

type ScriptSelection = { kind: "builtin"; script: RecordingScript } | { kind: "free"; text: string };

type Props = {
  voice: VoiceMeta | null;
  open: boolean;
  onClose: () => void;
  onUpdated: (voice: VoiceMeta) => void;
};

export function EditVoiceModal({ voice, open, onClose, onUpdated }: Props) {
  const [scripts, setScripts] = useState<RecordingScript[]>([]);
  const [selection, setSelection] = useState<ScriptSelection | null>(null);
  const [freeText, setFreeText] = useState("");
  const [name, setName] = useState("");
  const [language, setLanguage] = useState("English");
  const [recording, setRecording] = useState<RecorderValue | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [currentTranscript, setCurrentTranscript] = useState("");

  useEffect(() => {
    if (!open || !voice) return;

    setRecording(null);
    setSubmitting(false);
    setError(null);
    setName(voice.name);
    setLanguage(voice.language || "English");

    // Load the current transcript so we can show it and default the free-form
    // textarea to it.
    let cancelled = false;
    fetch(`/api/voices/${voice.id}`, { cache: "no-store" })
      .then((r) => r.json())
      .then((d: { voice: { transcript: string } }) => {
        if (cancelled) return;
        setCurrentTranscript(d.voice?.transcript ?? "");
        setFreeText(d.voice?.transcript ?? "");
      })
      .catch(() => {
        if (!cancelled) setCurrentTranscript("");
      });

    fetch("/api/scripts")
      .then((r) => r.json())
      .then((d: { scripts: RecordingScript[] }) => {
        if (cancelled) return;
        setScripts(d.scripts);
        // Pre-select the original script if the voice was recorded with one,
        // otherwise default to free-form with the existing transcript.
        const prior = voice.scriptId ? d.scripts.find((s) => s.id === voice.scriptId) : undefined;
        if (prior) {
          setSelection({ kind: "builtin", script: prior });
        } else {
          setSelection({ kind: "free", text: "" });
        }
      })
      .catch(() => {
        if (!cancelled) setScripts([]);
      });

    return () => {
      cancelled = true;
    };
  }, [open, voice]);

  const transcript = useMemo(() => {
    if (!selection) return "";
    return selection.kind === "builtin" ? selection.script.text : freeText.trim();
  }, [selection, freeText]);

  const trimmedName = name.trim();
  const nameChanged = !!voice && trimmedName.length > 0 && trimmedName !== voice.name;

  const canSave = useMemo(() => {
    if (submitting) return false;
    if (trimmedName.length === 0) return false;
    if (recording) {
      if (!transcript) return false;
      if (selection?.kind === "free" && transcript.length < 20) return false;
      return true;
    }
    return nameChanged;
  }, [recording, transcript, submitting, selection, trimmedName, nameChanged]);

  const save = async () => {
    if (!voice || !canSave) return;
    setSubmitting(true);
    setError(null);
    try {
      const form = new FormData();
      if (nameChanged) form.append("name", trimmedName);
      form.append("language", language);
      if (recording) {
        if (!transcript) throw new Error("transcript is required");
        form.append("transcript", transcript);
        form.append("refSeconds", String(recording.durationSeconds));
        if (selection?.kind === "builtin") form.append("scriptId", selection.script.id);
        form.append("ref", recording.blob, "ref.webm");
      }

      const res = await fetch(`/api/voices/${voice.id}`, { method: "PATCH", body: form });
      if (!res.ok) {
        const j = (await res.json().catch(() => ({ error: `HTTP ${res.status}` }))) as {
          error?: string;
        };
        throw new Error(j.error || `update failed (${res.status})`);
      }
      const j = (await res.json()) as { voice: VoiceMeta };
      onUpdated(j.voice);
      onClose();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSubmitting(false);
    }
  };

  if (!voice) return null;

  return (
    <Modal
      open={open}
      onClose={submitting ? () => {} : onClose}
      title={`Edit ${voice.name}`}
      subtitle="Rename the character, or record a new reference sample."
      widthClass="max-w-3xl"
      footer={
        <>
          <Button variant="ghost" onClick={onClose} disabled={submitting}>
            Cancel
          </Button>
          <Button disabled={!canSave} onClick={save}>
            {submitting ? "Saving…" : recording ? "Save new recording" : "Save"}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-6">
        <div className="flex items-center gap-3 rounded-xl border border-[var(--border)] bg-[var(--bg)] p-3">
          <div
            className="flex h-12 w-12 items-center justify-center rounded-xl text-2xl"
            style={{ background: `${voice.color}22`, border: `1px solid ${voice.color}55` }}
          >
            {voice.emoji}
          </div>
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-semibold text-[var(--text)]">{voice.name}</p>
            <p className="text-xs text-[var(--text-dim)]">
              Current sample · {voice.refSeconds.toFixed(1)}s
            </p>
          </div>
          <audio
            controls
            preload="none"
            src={`/api/voices/${voice.id}/audio?v=${encodeURIComponent(voice.updatedAt ?? voice.createdAt)}`}
            className="h-8"
          />
        </div>

        <Field label="Character name">
          <Input
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="e.g. Narrator Nora"
            maxLength={40}
          />
        </Field>

        <Field label="Language">
          <select
            value={language}
            onChange={(e) => setLanguage(e.target.value)}
            className="h-10 rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3 text-sm text-[var(--text)]"
          >
            {LANGUAGES.map((l) => (
              <option key={l} value={l}>
                {l}
              </option>
            ))}
          </select>
        </Field>

        <Field label="Script to read">
          <div className="flex flex-col gap-3">
            {scripts.map((s) => {
              const active = selection?.kind === "builtin" && selection.script.id === s.id;
              return (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => setSelection({ kind: "builtin", script: s })}
                  className={`rounded-xl border p-4 text-left transition ${
                    active
                      ? "border-[var(--accent)] bg-[var(--accent-soft)]"
                      : "border-[var(--border)] bg-[var(--bg)] hover:border-[var(--border-strong)]"
                  }`}
                >
                  <div className="flex items-center justify-between gap-3">
                    <span className="text-sm font-medium text-[var(--text)]">{s.title}</span>
                    <span className="text-xs text-[var(--text-dim)]">~{s.estimatedSeconds}s</span>
                  </div>
                  <p className="mt-1 text-xs text-[var(--text-muted)]">{s.description}</p>
                </button>
              );
            })}

            <button
              type="button"
              onClick={() => setSelection({ kind: "free", text: freeText })}
              className={`rounded-xl border p-4 text-left transition ${
                selection?.kind === "free"
                  ? "border-[var(--accent)] bg-[var(--accent-soft)]"
                  : "border-[var(--border)] bg-[var(--bg)] hover:border-[var(--border-strong)]"
              }`}
            >
              <div className="flex items-center justify-between gap-3">
                <span className="text-sm font-medium text-[var(--text)]">Free-form</span>
                <span className="text-xs text-[var(--text-dim)]">
                  {currentTranscript ? "keep or edit the current transcript" : "type your own transcript"}
                </span>
              </div>
            </button>
            {selection?.kind === "free" ? (
              <Textarea
                value={freeText}
                onChange={(e) => {
                  setFreeText(e.target.value);
                  setSelection({ kind: "free", text: e.target.value });
                }}
                placeholder="Type exactly what you will say when you record…"
                rows={4}
              />
            ) : null}
          </div>
        </Field>

        <div className="rounded-xl border border-[var(--border)] bg-[var(--bg)] p-5">
          <p className="mb-2 text-xs font-medium uppercase tracking-wider text-[var(--text-dim)]">
            Read this aloud
          </p>
          <p className="text-base leading-relaxed text-[var(--text)]">
            {transcript || <span className="text-[var(--text-dim)]">Pick a script above.</span>}
          </p>
        </div>

        <Recorder maxSeconds={20} warnAtSeconds={17} onChange={setRecording} />

        {error ? <p className="text-center text-xs text-[var(--danger)]">{error}</p> : null}
      </div>
    </Modal>
  );
}
