"use client";

import { useCallback, useEffect, useState } from "react";

import type { VoiceMeta } from "@/lib/voices";

import { EditVoiceModal } from "./edit-voice-modal";
import { GeneratePanel } from "./generate-panel";
import { NewVoiceModal } from "./new-voice-modal";
import { AddVoiceCard, VoiceCard } from "./voice-card";

type Props = {
  initialVoices: VoiceMeta[];
};

export function Library({ initialVoices }: Props) {
  const [voices, setVoices] = useState<VoiceMeta[]>(initialVoices);
  const [modalOpen, setModalOpen] = useState(initialVoices.length === 0);
  const [selectedId, setSelectedId] = useState<string | null>(initialVoices[0]?.id ?? null);
  const [editingVoice, setEditingVoice] = useState<VoiceMeta | null>(null);

  const refresh = useCallback(async () => {
    try {
      const res = await fetch("/api/voices", { cache: "no-store" });
      const j = (await res.json()) as { voices: VoiceMeta[] };
      setVoices(j.voices);
    } catch {
      // swallow — UI keeps showing last-known list
    }
  }, []);

  useEffect(() => {
    // In case the initial server render missed something (unlikely but cheap).
    refresh();
  }, [refresh]);

  const handleCreated = (voice: VoiceMeta) => {
    setVoices((prev) => [voice, ...prev.filter((v) => v.id !== voice.id)]);
    setSelectedId(voice.id);
  };

  const handleUpdated = (voice: VoiceMeta) => {
    setVoices((prev) => prev.map((v) => (v.id === voice.id ? voice : v)));
  };

  const handleDelete = async (id: string) => {
    await fetch(`/api/voices/${id}`, { method: "DELETE" });
    setVoices((prev) => prev.filter((v) => v.id !== id));
    if (selectedId === id) setSelectedId(null);
  };

  return (
    <>
      <section className="mx-auto max-w-6xl px-6 py-10">
        <div className="mb-6 flex items-end justify-between">
          <div>
            <h2 className="text-2xl font-semibold tracking-tight text-[var(--text)]">
              Voice library
            </h2>
            <p className="mt-1 text-sm text-[var(--text-dim)]">
              Your character voices — recorded and cloned entirely on this Mac.
            </p>
          </div>
        </div>

        {voices.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-[var(--border)] bg-[var(--bg-elev)] p-16 text-center">
            <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-[var(--accent-soft)] text-2xl text-[var(--accent)]">
              🎙️
            </div>
            <h3 className="text-lg font-semibold text-[var(--text)]">No voices yet</h3>
            <p className="mx-auto mt-2 max-w-md text-sm text-[var(--text-dim)]">
              Record a short sample to create your first character voice. Takes about 30 seconds.
            </p>
            <div className="mt-6">
              <button
                type="button"
                onClick={() => setModalOpen(true)}
                className="inline-flex items-center gap-2 rounded-xl bg-[var(--accent)] px-5 py-3 text-sm font-medium text-black transition hover:bg-[var(--accent-hover)]"
              >
                ＋ Record your first voice
              </button>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {voices.map((v) => (
              <VoiceCard
                key={v.id}
                voice={v}
                selected={selectedId === v.id}
                onSelect={() => setSelectedId(v.id)}
                onEdit={() => setEditingVoice(v)}
                onDelete={() => handleDelete(v.id)}
              />
            ))}
            <AddVoiceCard onClick={() => setModalOpen(true)} />
          </div>
        )}
      </section>

      {voices.length > 0 ? (
        <GeneratePanel voice={voices.find((v) => v.id === selectedId) ?? null} />
      ) : null}

      <NewVoiceModal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        onCreated={handleCreated}
      />

      <EditVoiceModal
        voice={editingVoice}
        open={editingVoice !== null}
        onClose={() => setEditingVoice(null)}
        onUpdated={handleUpdated}
      />
    </>
  );
}
