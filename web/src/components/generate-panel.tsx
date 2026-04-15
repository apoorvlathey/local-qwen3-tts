"use client";

import { useEffect, useRef, useState } from "react";

import type { OutputMeta } from "@/lib/outputs";
import type { VoiceMeta } from "@/lib/voices";

import { HistoryList } from "./history-list";
import { Button, Field, Textarea } from "./ui";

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

type Props = {
  voice: VoiceMeta | null;
};

export function GeneratePanel({ voice }: Props) {
  const [text, setText] = useState("");
  const [language, setLanguage] = useState<string>(voice?.language ?? "English");
  const [generating, setGenerating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [outputs, setOutputs] = useState<OutputMeta[]>([]);
  const [latestId, setLatestId] = useState<string | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);

  useEffect(() => {
    setLanguage(voice?.language ?? "English");
  }, [voice?.id, voice?.language]);

  useEffect(() => {
    fetch("/api/outputs", { cache: "no-store" })
      .then((r) => r.json())
      .then((d: { outputs: OutputMeta[] }) => setOutputs(d.outputs))
      .catch(() => {});
  }, []);

  const generate = async () => {
    if (!voice || !text.trim() || generating) return;
    setGenerating(true);
    setError(null);
    try {
      const res = await fetch("/api/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ voiceId: voice.id, text: text.trim(), language }),
      });
      if (!res.ok) {
        const j = (await res.json().catch(() => ({ error: `HTTP ${res.status}` }))) as { error?: string };
        throw new Error(j.error || `generation failed (${res.status})`);
      }
      const { output } = (await res.json()) as { output: OutputMeta };
      setOutputs((prev) => [output, ...prev.filter((o) => o.id !== output.id)]);
      setLatestId(output.id);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setGenerating(false);
    }
  };

  const deleteOutput = async (id: string) => {
    await fetch(`/api/outputs/${id}`, { method: "DELETE" });
    setOutputs((prev) => prev.filter((o) => o.id !== id));
    if (latestId === id) setLatestId(null);
  };

  // Cmd/Ctrl + Enter to generate
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === "Enter") {
        e.preventDefault();
        generate();
      }
    };
    const el = textareaRef.current;
    el?.addEventListener("keydown", handler);
    return () => el?.removeEventListener("keydown", handler);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [voice?.id, text, language, generating]);

  return (
    <section className="mx-auto max-w-6xl px-6 pb-20">
      <div className="rounded-2xl border border-[var(--border)] bg-[var(--bg-elev)] p-6">
        <div className="flex flex-col gap-5">
          <div className="flex items-center justify-between gap-4">
            <div>
              <h2 className="text-lg font-semibold text-[var(--text)]">Generate</h2>
              <p className="mt-0.5 text-xs text-[var(--text-dim)]">
                {voice
                  ? `Using "${voice.name}" · ${voice.language}`
                  : "Select a voice from the library to generate speech."}
              </p>
            </div>
            {voice ? (
              <div
                className="flex h-10 items-center gap-2 rounded-xl border px-3 text-sm"
                style={{ borderColor: `${voice.color}55`, background: `${voice.color}15` }}
              >
                <span className="text-lg">{voice.emoji}</span>
                <span className="font-medium text-[var(--text)]">{voice.name}</span>
              </div>
            ) : null}
          </div>

          <Field label="Text">
            <Textarea
              ref={textareaRef}
              value={text}
              onChange={(e) => setText(e.target.value)}
              placeholder={voice ? "Type what you want your character to say…" : "Select a voice first."}
              rows={4}
              disabled={!voice}
              maxLength={1800}
            />
          </Field>

          <div className="flex flex-wrap items-end justify-between gap-3">
            <Field label="Language">
              <select
                value={language}
                onChange={(e) => setLanguage(e.target.value)}
                disabled={!voice}
                className="h-10 rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3 text-sm text-[var(--text)] disabled:opacity-50"
              >
                {LANGUAGES.map((l) => (
                  <option key={l} value={l}>
                    {l}
                  </option>
                ))}
              </select>
            </Field>
            <div className="flex items-center gap-3">
              <span className="text-xs text-[var(--text-dim)]">
                ~7× realtime on Apple Silicon · press ⌘↵ to generate
              </span>
              <Button
                size="lg"
                disabled={!voice || !text.trim() || generating}
                onClick={generate}
              >
                {generating ? "Generating…" : "Generate speech"}
              </Button>
            </div>
          </div>

          {error ? (
            <div className="rounded-lg border border-[var(--danger)]/40 bg-[var(--danger)]/10 p-3 text-sm text-[var(--danger)]">
              {error}
            </div>
          ) : null}
        </div>
      </div>

      <HistoryList outputs={outputs} latestId={latestId} onDelete={deleteOutput} />
    </section>
  );
}
