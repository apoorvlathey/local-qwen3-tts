"use client";

import { useRef, useState } from "react";

import type { VoiceMeta } from "@/lib/voices";

import { Button } from "./ui";

type Props = {
  voice: VoiceMeta;
  selected: boolean;
  onSelect: () => void;
  onEdit: () => void;
  onDelete: () => void;
};

export function VoiceCard({ voice, selected, onSelect, onEdit, onDelete }: Props) {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [playing, setPlaying] = useState(false);
  const [confirmingDelete, setConfirmingDelete] = useState(false);

  const togglePlay = (e: React.MouseEvent) => {
    e.stopPropagation();
    const el = audioRef.current;
    if (!el) return;
    if (playing) {
      el.pause();
    } else {
      el.currentTime = 0;
      el.play().catch(() => {});
    }
  };

  return (
    <div
      role="button"
      tabIndex={0}
      onClick={onSelect}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          onSelect();
        }
      }}
      className={`group relative flex flex-col gap-3 rounded-2xl border p-5 text-left transition ${
        selected
          ? "border-[var(--accent)] bg-[var(--accent-soft)]"
          : "border-[var(--border)] bg-[var(--bg-elev)] hover:border-[var(--border-strong)]"
      }`}
    >
      <div className="flex items-start justify-between gap-3">
        <div
          className="flex h-12 w-12 items-center justify-center rounded-xl text-2xl"
          style={{ background: `${voice.color}22`, border: `1px solid ${voice.color}55` }}
        >
          {voice.emoji}
        </div>
        <div className="flex gap-1 opacity-0 transition group-hover:opacity-100 focus-within:opacity-100">
          <button
            type="button"
            onClick={togglePlay}
            className="rounded-lg border border-[var(--border)] bg-[var(--bg)] px-2 py-1 text-xs text-[var(--text-muted)] transition hover:border-[var(--border-strong)] hover:text-[var(--text)]"
            aria-label={playing ? "Pause preview" : "Play preview"}
          >
            {playing ? "❚❚" : "▶"}
          </button>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onEdit();
            }}
            className="rounded-lg border border-[var(--border)] bg-[var(--bg)] px-2 py-1 text-xs text-[var(--text-muted)] transition hover:border-[var(--border-strong)] hover:text-[var(--text)]"
            aria-label="Re-record"
            title="Re-record this voice"
          >
            ✎
          </button>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              if (confirmingDelete) {
                onDelete();
              } else {
                setConfirmingDelete(true);
                setTimeout(() => setConfirmingDelete(false), 3000);
              }
            }}
            className={`rounded-lg border px-2 py-1 text-xs transition ${
              confirmingDelete
                ? "border-[var(--danger)] bg-[var(--danger)]/10 text-[var(--danger)]"
                : "border-[var(--border)] bg-[var(--bg)] text-[var(--text-muted)] hover:border-[var(--danger)] hover:text-[var(--danger)]"
            }`}
          >
            {confirmingDelete ? "Confirm?" : "✕"}
          </button>
        </div>
      </div>

      <div className="min-w-0">
        <div className="flex items-center gap-2">
          <p className="truncate text-sm font-semibold text-[var(--text)]">{voice.name}</p>
          {selected ? (
            <span className="shrink-0 rounded-full bg-[var(--accent)] px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-black">
              Selected
            </span>
          ) : null}
        </div>
        <p className="mt-0.5 text-xs text-[var(--text-dim)]">
          {voice.language} · {voice.refSeconds.toFixed(1)}s sample
        </p>
      </div>

      <audio
        ref={audioRef}
        src={`/api/voices/${voice.id}/audio?v=${encodeURIComponent(voice.updatedAt ?? voice.createdAt)}`}
        preload="none"
        onPlay={() => setPlaying(true)}
        onPause={() => setPlaying(false)}
        onEnded={() => setPlaying(false)}
      />
    </div>
  );
}

export function AddVoiceCard({ onClick }: { onClick: () => void }) {
  return (
    <Button
      variant="secondary"
      onClick={onClick}
      className="flex h-full min-h-[148px] w-full items-center justify-center rounded-2xl border-2 border-dashed"
    >
      <span className="flex flex-col items-center gap-2">
        <span className="text-2xl">＋</span>
        <span className="text-sm">New voice</span>
      </span>
    </Button>
  );
}
