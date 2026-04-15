"use client";

import { useEffect, useState } from "react";
import type { HealthStatus } from "@/lib/backend";

export function HealthPill() {
  const [health, setHealth] = useState<HealthStatus | null>(null);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    let cancelled = false;

    const tick = async () => {
      try {
        const res = await fetch("/api/health", { cache: "no-store" });
        const data = (await res.json()) as HealthStatus;
        if (!cancelled) setHealth(data);
      } catch {
        if (!cancelled) {
          setHealth({
            status: "down",
            model_id: "",
            device: null,
            dtype: null,
            loaded: false,
            load_seconds: null,
          });
        }
      }
    };

    tick();
    const id = setInterval(tick, 5000);
    return () => {
      cancelled = true;
      clearInterval(id);
    };
  }, []);

  const status = health?.status ?? "down";
  const color =
    status === "ok"
      ? "var(--success)"
      : status === "loading"
        ? "var(--accent)"
        : "var(--danger)";
  const label =
    status === "ok"
      ? "Model ready"
      : status === "loading"
        ? "Loading model…"
        : "Backend offline";

  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="flex items-center gap-2 rounded-full border border-[var(--border)] bg-[var(--bg-elev)] px-3 py-1.5 text-xs font-medium text-[var(--text-muted)] transition hover:border-[var(--border-strong)] hover:text-[var(--text)]"
        aria-label="Backend status"
      >
        <span
          className={status === "ok" ? "h-2 w-2 rounded-full" : "h-2 w-2 rounded-full pulse-dot"}
          style={{ background: color, boxShadow: `0 0 8px ${color}` }}
        />
        {label}
      </button>
      {open && health ? (
        <div className="absolute right-0 z-10 mt-2 w-72 rounded-xl border border-[var(--border)] bg-[var(--bg-elev)] p-4 text-xs shadow-2xl">
          <DetailRow label="Status" value={health.status} />
          <DetailRow label="Model" value={health.model_id || "—"} mono />
          <DetailRow label="Device" value={health.device ?? "—"} />
          <DetailRow label="Dtype" value={health.dtype ?? "—"} mono />
          <DetailRow
            label="Load time"
            value={health.load_seconds != null ? `${health.load_seconds.toFixed(1)}s` : "—"}
          />
          {status === "down" ? (
            <p className="mt-3 text-[var(--text-dim)]">
              Start the Python server: <code className="font-mono text-[var(--accent)]">python server.py</code>
            </p>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

function DetailRow({ label, value, mono }: { label: string; value: string; mono?: boolean }) {
  return (
    <div className="flex justify-between gap-3 py-1">
      <span className="text-[var(--text-dim)]">{label}</span>
      <span className={mono ? "font-mono text-[var(--text)]" : "text-[var(--text)]"}>{value}</span>
    </div>
  );
}
