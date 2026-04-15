"use client";

import { useEffect, useRef } from "react";

import type { OutputMeta } from "@/lib/outputs";

type Props = {
  outputs: OutputMeta[];
  latestId: string | null;
  onDelete: (id: string) => void;
};

function formatTime(iso: string): string {
  const d = new Date(iso);
  return d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" });
}

function formatRatio(genSec: number, dur: number): string {
  if (!dur || !genSec) return "";
  const ratio = genSec / dur;
  return `${ratio.toFixed(1)}× realtime`;
}

export function HistoryList({ outputs, latestId, onDelete }: Props) {
  const latestRef = useRef<HTMLLIElement | null>(null);

  // Auto-play latest output when it changes
  useEffect(() => {
    if (!latestId) return;
    const audio = document.querySelector<HTMLAudioElement>(`audio[data-id="${latestId}"]`);
    if (audio) {
      audio.play().catch(() => {});
      latestRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
    }
  }, [latestId]);

  if (outputs.length === 0) {
    return (
      <div className="mt-8 rounded-2xl border border-dashed border-[var(--border)] bg-[var(--bg-elev)] p-10 text-center">
        <p className="text-sm text-[var(--text-dim)]">
          Generated clips will appear here. Nothing yet.
        </p>
      </div>
    );
  }

  return (
    <div className="mt-8">
      <div className="mb-3 flex items-center justify-between">
        <h3 className="text-xs font-semibold uppercase tracking-wider text-[var(--text-dim)]">
          History
        </h3>
        <span className="text-xs text-[var(--text-dim)]">{outputs.length} clip{outputs.length === 1 ? "" : "s"}</span>
      </div>
      <ul className="flex flex-col gap-3">
        {outputs.map((o) => {
          const isLatest = o.id === latestId;
          return (
            <li
              key={o.id}
              ref={isLatest ? latestRef : null}
              className={`flex flex-col gap-3 rounded-xl border p-4 transition ${
                isLatest
                  ? "border-[var(--accent)] bg-[var(--accent-soft)]"
                  : "border-[var(--border)] bg-[var(--bg-elev)]"
              }`}
            >
              <div className="flex items-start justify-between gap-4">
                <div className="flex min-w-0 items-start gap-3">
                  <div
                    className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-xl"
                    style={{ background: `${o.voiceColor}22`, border: `1px solid ${o.voiceColor}55` }}
                  >
                    {o.voiceEmoji}
                  </div>
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium text-[var(--text)]">{o.voiceName}</p>
                    <p className="line-clamp-2 text-xs text-[var(--text-muted)]">{o.text}</p>
                    <p className="mt-1 font-mono text-[10px] text-[var(--text-dim)]">
                      {formatTime(o.createdAt)} · {o.language} · {o.durationSeconds.toFixed(1)}s
                      {o.generationSeconds ? ` · ${formatRatio(o.generationSeconds, o.durationSeconds)}` : ""}
                    </p>
                  </div>
                </div>
                <div className="flex shrink-0 items-center gap-1">
                  <a
                    href={`/api/outputs/${o.id}/audio`}
                    download={`${o.id}.wav`}
                    className="rounded-lg border border-[var(--border)] bg-[var(--bg)] px-2 py-1 text-xs text-[var(--text-muted)] transition hover:border-[var(--border-strong)] hover:text-[var(--text)]"
                  >
                    ↓
                  </a>
                  <button
                    type="button"
                    onClick={() => onDelete(o.id)}
                    className="rounded-lg border border-[var(--border)] bg-[var(--bg)] px-2 py-1 text-xs text-[var(--text-muted)] transition hover:border-[var(--danger)] hover:text-[var(--danger)]"
                  >
                    ✕
                  </button>
                </div>
              </div>
              <audio
                controls
                data-id={o.id}
                src={`/api/outputs/${o.id}/audio`}
                preload="none"
                className="w-full"
              />
            </li>
          );
        })}
      </ul>
    </div>
  );
}
