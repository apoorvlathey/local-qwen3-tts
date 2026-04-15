import { HealthPill } from "@/components/health-pill";
import { Library } from "@/components/library";
import { listVoices } from "@/lib/voices";

export const dynamic = "force-dynamic";

export default async function Home() {
  const voices = await listVoices();

  return (
    <main className="min-h-screen">
      <header className="sticky top-0 z-20 border-b border-[var(--border)] bg-[var(--bg-elev)]/95 backdrop-blur">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-6 py-4">
          <div className="flex items-center gap-3">
            <div
              className="flex h-9 w-9 items-center justify-center rounded-xl text-lg"
              style={{ background: "var(--accent-soft)", color: "var(--accent)" }}
            >
              ◐
            </div>
            <div>
              <h1 className="text-base font-semibold tracking-tight text-[var(--text)]">
                Qwen3-TTS Studio
              </h1>
              <p className="text-xs text-[var(--text-dim)]">
                Local voice cloning · runs entirely on your Mac
              </p>
            </div>
          </div>
          <HealthPill />
        </div>
      </header>

      <Library initialVoices={voices} />
    </main>
  );
}
