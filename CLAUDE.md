# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Boot & common commands

```bash
./start.sh                          # boots Python sidecar (:8765) + Next.js UI (:3939) together; one Ctrl-C kills both
source .venv/bin/activate && python server.py     # model server only
cd web && pnpm dev                                 # UI only (pinned to 3939, not 3000)

# Typecheck / lint / build the UI:
cd web && pnpm exec tsc --noEmit
cd web && pnpm lint
cd web && pnpm build

# CLI fallback (spawns its own Python, reloads the model — slower per run):
python clone.py --voice <slug> --text "..." --out out.wav
python clone.py --ref-audio samples/x.wav --ref-text "transcript" --text "..." --out out.wav

python smoke_test.py                # end-to-end sanity check
```

There is no test suite; smoke tests are ad-hoc.

## Architecture (two processes + a shared filesystem)

```
Next.js (3939)  ──HTTP──▶  FastAPI (8765)
  UI + filesystem            model resident in memory
  ffmpeg decode              asyncio.Lock serialises generations
       │
       ▼
  voices/{id}/{ref.wav, transcript.txt, meta.json}
  outputs/{timestamp-id}.{wav,json}
```

- **`server.py`** holds `Qwen3TTSModel` in process memory, exposes `/health` + `/generate`. Generations are serialised by an `asyncio.Lock` because the model is not thread-safe. CORS is hardcoded to `localhost:3939` / `127.0.0.1:3939` — update it if you move the UI port.
- **`web/`** owns the filesystem. All voice CRUD happens through `src/lib/voices.ts` and Next.js route handlers under `src/app/api/`. Generation requests proxy through `api/generate/route.ts`, which loads the voice's `transcript.txt` + `ref.wav` and forwards a JSON body to the FastAPI sidecar.
- **`clone.py`** is a standalone CLI that loads the model itself — kept in sync with the UI's voice library so `--voice <slug>` reads the same `voices/<slug>/` directory.
- **`web/src/lib/paths.ts`** is the single source of truth for the shared filesystem: `PROJECT_ROOT = path.resolve(process.cwd(), "..")`. The Next.js process must be started from `web/` for this to resolve correctly.
- **`web/src/lib/backend.ts`** holds `BACKEND_URL` (default `http://127.0.0.1:8765`, override with `QWEN3_TTS_BACKEND`). `fetchBackendHealth` is what the health pill calls.
- **Audio pipeline**: browser records webm/opus → POSTed to Next.js → `web/src/lib/ffmpeg.ts` spawns system `ffmpeg` to transcode to 22050 Hz mono PCM s16le WAV → written to `voices/{id}/ref.wav`. `ffmpeg` must be on `$PATH`.
- **Voice IDs** are slugs (`SLUG_RE = /^[a-z0-9][a-z0-9-]{0,39}$/`) and are the directory name; the display `name` is cosmetic and can change without touching the id. The PATCH route on `api/voices/[id]` does meta-only updates when no `ref` file is sent and recording-replacement updates when one is.
- **Output IDs** are `YYYYMMDD-HHMMSS-mmm-{voiceSlug}` (`web/src/lib/outputs.ts`). Strict regex validation in `assertValidOutputId`.

## Offline-first invariants — don't break these

The repo is engineered so that, after the first model download + `pnpm install`, **everything runs with no network**. Several non-obvious things hold this together; if you break them the app will hang on first startup or quietly fail in airplane mode.

- **Python entrypoints check the HF cache and set env vars BEFORE importing transformers / qwen_tts.** See `_is_model_cached(...)` and the `os.environ.setdefault("HF_HUB_OFFLINE", "1")` block at the top of both `server.py` and `clone.py`. Importing `transformers` or `qwen_tts` above that block re-introduces a Hub probe.
- **Both entrypoints resolve `MODEL_ID` to a local snapshot path via `snapshot_download(...)` and pass that directory to `from_pretrained`.** This is what lets `transformers` short-circuit its `is_base_mistral` Hub probe under `HF_HUB_OFFLINE=1`. Don't pass the bare `"org/name"` id to `from_pretrained`.
- **No `next/font/google` anywhere.** `globals.css` uses a system font stack. Adding a Google font dependency reintroduces a network fetch on first build.
- **`start.sh` exports `NEXT_TELEMETRY_DISABLED=1`.** Keep it.
- Watch the boot log for `HF_HUB_OFFLINE=1 — model cache hit … running fully offline`. If it instead says `model not yet cached`, the next run will download.

## Working in `web/`

`web/AGENTS.md` (re-exported by `web/CLAUDE.md`) reads:

> **This is NOT the Next.js you know.** This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` before writing any code. Heed deprecation notices.

Concretely, this is **Next.js 16 + React 19 (App Router)**. Notable conventions in this repo:

- Route handlers receive `params` as a **Promise**: `{ params }: { params: Promise<{ id: string }> }`, then `const { id } = await params`.
- API routes use `Response.json(...)` and `request.formData()` directly — no Next-specific JSON wrapper.
- Force-dynamic routes use `export const dynamic = "force-dynamic"`.
- When unsure about an API surface (route handlers, metadata, `next/font`, caching), grep `web/node_modules/next/dist/docs/01-app/` first.

## Model / device knobs

- `QWEN3_TTS_MODEL` overrides the model id at server / CLI startup. Default is `Qwen/Qwen3-TTS-12Hz-0.6B-Base`; the 1.7B variant exists at `Qwen/Qwen3-TTS-12Hz-1.7B-Base` (better prosody, ~3× latency).
- `pick_device()` in both `server.py` and `clone.py` selects MPS → CUDA → CPU. `bfloat16` on accelerator, `float32` on CPU. `attn_implementation="sdpa"` (flash-attn-2 is CUDA-only).
- If a torch upgrade hits an MPS-unsupported op, edit `pick_device()` to force CPU (or pass `--device cpu` to the CLI).
- Typical generation is ~7× realtime on Apple Silicon; first cold load is ~17 s, warm cache ~5 s.

## Security boundary

`server.py:_resolve_safe_path` validates that any `ref_audio_path` from the Next.js layer resolves under the project root before opening it. Don't bypass this — it's the only thing stopping a misbehaving frontend from reading arbitrary files.
