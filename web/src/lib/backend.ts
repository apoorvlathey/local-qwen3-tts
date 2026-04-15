/**
 * Single source of truth for talking to the Python FastAPI sidecar.
 * Override with QWEN3_TTS_BACKEND env var if you change the port.
 */
export const BACKEND_URL = process.env.QWEN3_TTS_BACKEND ?? "http://127.0.0.1:8765";

export type HealthStatus = {
  status: "ok" | "loading" | "down";
  model_id: string;
  device: string | null;
  dtype: string | null;
  loaded: boolean;
  load_seconds: number | null;
};

export async function fetchBackendHealth(): Promise<HealthStatus> {
  try {
    const res = await fetch(`${BACKEND_URL}/health`, {
      cache: "no-store",
      signal: AbortSignal.timeout(2000),
    });
    if (!res.ok) throw new Error(`backend ${res.status}`);
    return (await res.json()) as HealthStatus;
  } catch {
    return {
      status: "down",
      model_id: "",
      device: null,
      dtype: null,
      loaded: false,
      load_seconds: null,
    };
  }
}
