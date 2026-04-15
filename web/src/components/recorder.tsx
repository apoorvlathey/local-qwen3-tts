"use client";

import { useCallback, useEffect, useRef, useState } from "react";

import { Button } from "./ui";

export type RecorderValue = {
  blob: Blob;
  durationSeconds: number;
  url: string;
};

type RecorderProps = {
  maxSeconds?: number;
  warnAtSeconds?: number;
  onChange: (value: RecorderValue | null) => void;
};

type State = "idle" | "requesting" | "recording" | "recorded" | "error";

const MIME_CANDIDATES = [
  "audio/webm;codecs=opus",
  "audio/webm",
  "audio/mp4;codecs=mp4a.40.2",
  "audio/mp4",
  "audio/ogg;codecs=opus",
];

function pickSupportedMime(): string | undefined {
  if (typeof MediaRecorder === "undefined") return undefined;
  for (const m of MIME_CANDIDATES) {
    if (MediaRecorder.isTypeSupported(m)) return m;
  }
  return undefined;
}

export function Recorder({ maxSeconds = 20, warnAtSeconds = 17, onChange }: RecorderProps) {
  const [state, setState] = useState<State>("idle");
  const [error, setError] = useState<string | null>(null);
  const [seconds, setSeconds] = useState(0);
  const [level, setLevel] = useState(0);
  const [value, setValue] = useState<RecorderValue | null>(null);

  const recorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const rafRef = useRef<number | null>(null);
  const startedAtRef = useRef(0);
  const chunksRef = useRef<BlobPart[]>([]);

  const cleanup = useCallback(() => {
    if (rafRef.current != null) cancelAnimationFrame(rafRef.current);
    rafRef.current = null;
    analyserRef.current?.disconnect();
    analyserRef.current = null;
    if (audioCtxRef.current && audioCtxRef.current.state !== "closed") {
      audioCtxRef.current.close().catch(() => {});
    }
    audioCtxRef.current = null;
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
  }, []);

  const stop = useCallback(() => {
    const rec = recorderRef.current;
    if (rec && rec.state !== "inactive") {
      rec.stop();
    }
  }, []);

  useEffect(() => {
    return () => {
      stop();
      cleanup();
      if (value?.url) URL.revokeObjectURL(value.url);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const start = useCallback(async () => {
    setError(null);
    setState("requesting");
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true, channelCount: 1 },
      });
      streamRef.current = stream;

      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      const ctx = new AudioCtx();
      audioCtxRef.current = ctx;
      const source = ctx.createMediaStreamSource(stream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 512;
      source.connect(analyser);
      analyserRef.current = analyser;

      const data = new Uint8Array(analyser.fftSize);
      const tick = () => {
        analyser.getByteTimeDomainData(data);
        let sumSq = 0;
        for (let i = 0; i < data.length; i++) {
          const v = (data[i] - 128) / 128;
          sumSq += v * v;
        }
        const rms = Math.sqrt(sumSq / data.length);
        setLevel(Math.min(1, rms * 3));
        rafRef.current = requestAnimationFrame(tick);
      };
      tick();

      const mime = pickSupportedMime();
      const rec = mime ? new MediaRecorder(stream, { mimeType: mime }) : new MediaRecorder(stream);
      recorderRef.current = rec;
      chunksRef.current = [];

      rec.ondataavailable = (e) => {
        if (e.data && e.data.size > 0) chunksRef.current.push(e.data);
      };

      rec.onstop = () => {
        const elapsed = (performance.now() - startedAtRef.current) / 1000;
        const blob = new Blob(chunksRef.current, { type: rec.mimeType || mime || "audio/webm" });
        const url = URL.createObjectURL(blob);
        const next: RecorderValue = { blob, durationSeconds: elapsed, url };
        setValue(next);
        onChange(next);
        setState("recorded");
        cleanup();
      };

      rec.onerror = (e) => {
        setError((e as unknown as { error?: Error }).error?.message ?? "recording failed");
        setState("error");
        cleanup();
      };

      startedAtRef.current = performance.now();
      rec.start();
      setState("recording");
      setSeconds(0);
    } catch (err) {
      setError((err as Error).message || "could not access microphone");
      setState("error");
      cleanup();
    }
  }, [cleanup, onChange]);

  // Duration counter + auto-stop at maxSeconds
  useEffect(() => {
    if (state !== "recording") return;
    const id = setInterval(() => {
      const elapsed = (performance.now() - startedAtRef.current) / 1000;
      setSeconds(elapsed);
      if (elapsed >= maxSeconds) stop();
    }, 100);
    return () => clearInterval(id);
  }, [state, maxSeconds, stop]);

  const reset = useCallback(() => {
    if (value?.url) URL.revokeObjectURL(value.url);
    setValue(null);
    onChange(null);
    setSeconds(0);
    setLevel(0);
    setState("idle");
    setError(null);
  }, [value, onChange]);

  const remaining = Math.max(0, maxSeconds - seconds);
  const warning = state === "recording" && seconds >= warnAtSeconds;

  return (
    <div className="flex flex-col items-center gap-5">
      <div className="relative flex h-40 w-40 items-center justify-center">
        <div
          className="absolute inset-0 rounded-full transition"
          style={{
            background: `radial-gradient(circle, var(--accent-soft) 0%, transparent 70%)`,
            transform: `scale(${1 + level * 0.5})`,
            opacity: state === "recording" ? 1 : 0.3,
          }}
        />
        <div
          className="relative flex h-28 w-28 items-center justify-center rounded-full border-2 text-3xl transition"
          style={{
            borderColor: state === "recording" ? "var(--accent)" : "var(--border-strong)",
            background: state === "recording" ? "var(--accent-soft)" : "var(--bg-elev-2)",
            boxShadow: state === "recording" ? `0 0 ${20 + level * 40}px var(--accent-soft)` : undefined,
          }}
        >
          {state === "recording" ? (
            <span className="font-mono text-lg text-[var(--accent)]">
              {seconds.toFixed(1)}s
            </span>
          ) : state === "recorded" && value ? (
            <span className="text-[var(--success)]">✓</span>
          ) : state === "requesting" ? (
            <span className="spin text-[var(--text-muted)]">◐</span>
          ) : (
            <span className="text-[var(--text-muted)]">●</span>
          )}
        </div>
      </div>

      {state === "recording" ? (
        <p
          className={`text-xs font-medium ${warning ? "text-[var(--danger)]" : "text-[var(--text-dim)]"}`}
        >
          {warning ? `${remaining.toFixed(0)}s left — auto-stop at ${maxSeconds}s` : `Recording — stop anytime`}
        </p>
      ) : state === "recorded" && value ? (
        <p className="text-xs text-[var(--text-dim)]">
          Recorded {value.durationSeconds.toFixed(1)}s
        </p>
      ) : state === "error" ? (
        <p className="max-w-md text-center text-xs text-[var(--danger)]">{error}</p>
      ) : (
        <p className="text-xs text-[var(--text-dim)]">
          Read the script above out loud · max {maxSeconds}s
        </p>
      )}

      <div className="flex items-center gap-3">
        {state === "idle" || state === "error" ? (
          <Button onClick={start} size="lg">
            ● Start recording
          </Button>
        ) : null}
        {state === "requesting" ? (
          <Button disabled size="lg">
            Requesting mic…
          </Button>
        ) : null}
        {state === "recording" ? (
          <Button onClick={stop} size="lg" variant="secondary">
            ■ Stop
          </Button>
        ) : null}
        {state === "recorded" && value ? (
          <>
            <audio controls src={value.url} className="h-10" />
            <Button onClick={reset} size="md" variant="ghost">
              Re-record
            </Button>
          </>
        ) : null}
      </div>
    </div>
  );
}
