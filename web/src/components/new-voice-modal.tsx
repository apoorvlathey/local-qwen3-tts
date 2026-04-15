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

const EMOJIS = ["🎙️", "🎧", "🗣️", "👤", "🧙", "🤖", "🦊", "🐺", "🦁", "🐻", "👑", "🌟", "🎭", "🌊", "🔥"];

const COLORS = [
  "#f59e0b",
  "#f43f5e",
  "#10b981",
  "#0ea5e9",
  "#8b5cf6",
  "#d946ef",
  "#f97316",
  "#14b8a6",
];

type Step = "setup" | "record";

type Props = {
  open: boolean;
  onClose: () => void;
  onCreated: (voice: VoiceMeta) => void;
};

type ScriptSelection = { kind: "builtin"; script: RecordingScript } | { kind: "free"; text: string };

export function NewVoiceModal({ open, onClose, onCreated }: Props) {
  const [step, setStep] = useState<Step>("setup");
  const [name, setName] = useState("");
  const [emoji, setEmoji] = useState(EMOJIS[0]);
  const [color, setColor] = useState(COLORS[0]);
  const [language, setLanguage] = useState(LANGUAGES[0]);
  const [scripts, setScripts] = useState<RecordingScript[]>([]);
  const [selection, setSelection] = useState<ScriptSelection | null>(null);
  const [freeText, setFreeText] = useState("");
  const [recording, setRecording] = useState<RecorderValue | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    // reset everything on open
    setStep("setup");
    setName("");
    setEmoji(EMOJIS[0]);
    setColor(COLORS[0]);
    setLanguage(LANGUAGES[0]);
    setSelection(null);
    setFreeText("");
    setRecording(null);
    setSubmitting(false);
    setError(null);

    fetch("/api/scripts")
      .then((r) => r.json())
      .then((d: { scripts: RecordingScript[] }) => {
        setScripts(d.scripts);
        if (d.scripts[0]) setSelection({ kind: "builtin", script: d.scripts[0] });
      })
      .catch(() => setScripts([]));
  }, [open]);

  const transcript = useMemo(() => {
    if (!selection) return "";
    return selection.kind === "builtin" ? selection.script.text : selection.kind === "free" ? freeText.trim() : "";
  }, [selection, freeText]);

  const canProceedToRecord = useMemo(() => {
    if (!name.trim()) return false;
    if (!selection) return false;
    if (selection.kind === "free" && freeText.trim().length < 20) return false;
    return true;
  }, [name, selection, freeText]);

  const canSave = useMemo(() => {
    return !!recording && !!transcript && !submitting;
  }, [recording, transcript, submitting]);

  const save = async () => {
    if (!recording || !transcript) return;
    setSubmitting(true);
    setError(null);
    try {
      const form = new FormData();
      form.append("name", name.trim());
      form.append("emoji", emoji);
      form.append("color", color);
      form.append("language", language);
      form.append("transcript", transcript);
      form.append("refSeconds", String(recording.durationSeconds));
      if (selection?.kind === "builtin") form.append("scriptId", selection.script.id);
      form.append("ref", recording.blob, "ref.webm");

      const res = await fetch("/api/voices", { method: "POST", body: form });
      if (!res.ok) {
        const j = (await res.json().catch(() => ({ error: `HTTP ${res.status}` }))) as { error?: string };
        throw new Error(j.error || `save failed (${res.status})`);
      }
      const j = (await res.json()) as { voice: VoiceMeta };
      onCreated(j.voice);
      onClose();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSubmitting(false);
    }
  };

  const footer =
    step === "setup" ? (
      <>
        <Button variant="ghost" onClick={onClose}>
          Cancel
        </Button>
        <Button disabled={!canProceedToRecord} onClick={() => setStep("record")}>
          Next: record →
        </Button>
      </>
    ) : (
      <>
        <Button variant="ghost" onClick={() => setStep("setup")} disabled={submitting}>
          ← Back
        </Button>
        <Button disabled={!canSave} onClick={save}>
          {submitting ? "Saving…" : "Save voice"}
        </Button>
      </>
    );

  return (
    <Modal
      open={open}
      onClose={submitting ? () => {} : onClose}
      title={step === "setup" ? "New voice — step 1 of 2" : "New voice — step 2 of 2"}
      subtitle={
        step === "setup"
          ? "Pick a name and a script to read aloud."
          : "Read the script below at a natural pace."
      }
      widthClass="max-w-3xl"
      footer={footer}
    >
      {step === "setup" ? (
        <div className="flex flex-col gap-6">
          <div className="grid gap-5 md:grid-cols-[1fr_auto]">
            <Field label="Character name">
              <Input
                autoFocus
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
          </div>

          <Field label="Emoji">
            <div className="flex flex-wrap gap-2">
              {EMOJIS.map((e) => (
                <button
                  key={e}
                  type="button"
                  onClick={() => setEmoji(e)}
                  className={`flex h-10 w-10 items-center justify-center rounded-xl border text-xl transition ${
                    emoji === e
                      ? "border-[var(--accent)] bg-[var(--accent-soft)]"
                      : "border-[var(--border)] hover:border-[var(--border-strong)]"
                  }`}
                  aria-label={`Emoji ${e}`}
                >
                  {e}
                </button>
              ))}
            </div>
          </Field>

          <Field label="Color">
            <div className="flex flex-wrap gap-2">
              {COLORS.map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => setColor(c)}
                  className={`h-9 w-9 rounded-xl border-2 transition ${
                    color === c ? "border-[var(--text)]" : "border-transparent hover:border-[var(--border-strong)]"
                  }`}
                  style={{ background: c }}
                  aria-label={`Color ${c}`}
                />
              ))}
            </div>
          </Field>

          <Field label="Script to read" hint="We know the transcript of the built-in scripts, so you don't have to type anything.">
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
                    <p className="mt-2 line-clamp-2 text-xs text-[var(--text-dim)]">{s.text}</p>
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
                  <span className="text-xs text-[var(--text-dim)]">type your own transcript</span>
                </div>
                <p className="mt-1 text-xs text-[var(--text-muted)]">
                  Read whatever you like. You'll type the exact transcript here, word-for-word.
                </p>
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
        </div>
      ) : (
        <div className="flex flex-col gap-6">
          <div className="rounded-xl border border-[var(--border)] bg-[var(--bg)] p-5">
            <p className="mb-2 text-xs font-medium uppercase tracking-wider text-[var(--text-dim)]">
              Read this aloud
            </p>
            <p className="text-base leading-relaxed text-[var(--text)]">{transcript}</p>
          </div>
          <Recorder maxSeconds={20} warnAtSeconds={17} onChange={setRecording} />
          {error ? <p className="text-center text-xs text-[var(--danger)]">{error}</p> : null}
        </div>
      )}
    </Modal>
  );
}
