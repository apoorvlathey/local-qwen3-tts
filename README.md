# Qwen3-TTS Studio — local voice cloning on Apple Silicon

Runs `Qwen/Qwen3-TTS-12Hz-0.6B-Base` on Mac MPS with a Next.js UI for
recording, managing, and cloning character voices — all fully on-device.
Verified on Apple Silicon.

## Architecture

```
┌────────────────────┐       ┌──────────────────────┐
│  Next.js (3939)    │ HTTP ▶│ FastAPI (8765)       │
│  - UI + recording  │       │ - model in memory    │
│  - filesystem CRUD │       │ - /health, /generate │
│  - ffmpeg decode   │       └──────────────────────┘
└────────────────────┘
        │
        ▼
   voices/{id}/ref.wav + meta.json + transcript.txt
   outputs/{timestamp-id}.wav + .json
```

The Python FastAPI sidecar loads the model once (~5 s from cache) and stays
resident. An asyncio lock serialises generations. Next.js owns the filesystem
and proxies generation requests through. The CLI (`clone.py`) is an
independent fallback.

**Fully offline after first run.** Both `server.py` and `clone.py` detect
the model cache at startup, flip on `HF_HUB_OFFLINE=1` + `TRANSFORMERS_OFFLINE=1`,
and resolve the model id to a local snapshot path so `transformers` never
probes HuggingFace Hub. The Next.js UI uses system fonts (no Google Fonts)
and `start.sh` sets `NEXT_TELEMETRY_DISABLED=1`. Once the model is cached
and `pnpm install` has run, you can unplug your wifi and every feature
still works.

## First-time setup

```bash
# Python side
uv venv --python 3.12
source .venv/bin/activate
uv pip install qwen-tts fastapi 'uvicorn[standard]' python-multipart

# Next.js side
cd web && pnpm install && cd ..
```

The model (~1.5 GB) is downloaded on first run from HuggingFace into
`~/.cache/huggingface/hub`.

> **SoX warning:** the `qwen-tts` install prints a `SoX could not be found`
> message at import time. It's harmless on Mac — generation works without sox.
> If you want to silence it: `brew install sox`.

## Running the app

```bash
./start.sh
```

Boots both the model server and the UI. Open **http://localhost:3939**.
Ctrl-C shuts down both cleanly. Logs are prefixed `[py]` and `[web]`.

Run them individually if you prefer:

```bash
# terminal 1
source .venv/bin/activate && python server.py   # :8765

# terminal 2
cd web && pnpm dev                              # :3939
```

## Using the UI

1. **First run** → the New Voice modal opens automatically.
2. **Step 1** — pick a name, emoji, color, language. Choose one of the built-in
   scripts (pangrams / conversational / narrative) — we store its exact text as
   the transcript so you never have to type it. Or switch to **Free-form** and
   type your own transcript.
3. **Step 2** — hit **Start recording**, read the script aloud, stop. Preview
   the take, re-record if needed, then **Save voice**.
4. The voice appears as a card in the library. Click it to select, type any
   text in the Generate panel, press ⌘↵ (or click Generate speech). The clip
   shows up in History — play, download, delete.
5. **Re-record a voice** — hover any card and hit the **✎** pencil button.
   This keeps the name, emoji, and color but lets you swap the reference
   recording, change the transcript, and (optionally) switch the default
   language. The card's preview audio refreshes immediately.
6. **Delete a voice** — hover the card, click **✕** twice (the second click
   confirms).

Mac Chrome records as webm/opus; the server converts to 22050 Hz mono WAV
via `ffmpeg` before storing.

## CLI fallback (`clone.py`)

The CLI is kept in sync with the UI's voice library — use a saved character
directly:

```bash
source .venv/bin/activate
python clone.py --voice my-character --text "Say something." --out hi.wav
```

Or keep using ad-hoc references:

```bash
python clone.py \
    --ref-audio samples/me.wav \
    --ref-text "the exact words I said in me.wav" \
    --text "What you want the cloned voice to say." \
    --out me_speaking.wav
```

Add `--language Chinese` (or any of the 10 supported) to override. When
`--voice` is used, the language defaults to what's stored with the voice.

The CLI spawns its own Python process and reloads the model — slower per run
than the server. Use it when you want batch jobs or don't want the UI running.

## Files

```
qwen3-tts/
├── server.py             FastAPI sidecar (model in memory)
├── clone.py              CLI voice cloning (fallback)
├── smoke_test.py         end-to-end sanity check
├── start.sh              boot both servers
├── samples/              reference audio samples
├── voices/               saved character voices (created by UI)
├── outputs/              generated clips (created by UI)
└── web/                  Next.js 16 + React 19 UI
    ├── src/app/          pages + API routes
    ├── src/components/   client components
    └── src/lib/          server-side helpers
```

## Performance notes

- The 0.6B Base model fits comfortably in modest unified memory (16 GB+).
- `attn_implementation="sdpa"` — flash-attention-2 is CUDA-only.
- `bfloat16` on MPS in torch ≥ 2.1 for memory savings.
- Typical generation: **~7× realtime** on Apple Silicon (5 s clip ≈ 35 s to render).
- First model load after a fresh download: ~17 s. Warm cache loads: ~5 s.
- If MPS hits an unsupported op after a torch upgrade, fall back with
  `QWEN3_TTS_MODEL=... python server.py` after editing `pick_device()` to
  force CPU, or pass `--device cpu` to the CLI.
- A 1.7 B Base variant is available (`Qwen/Qwen3-TTS-12Hz-1.7B-Base`) — set
  `QWEN3_TTS_MODEL` env var when starting `server.py` for higher quality at
  ~3× the latency.

## Troubleshooting

- **Backend pill shows "offline"** — `python server.py` is not running, or it
  crashed on startup. Check `[py]` logs.
- **Recording permission denied** — browser needs microphone access on
  localhost. In Chrome: Settings → Privacy → Site settings → Microphone.
- **`ffmpeg not found`** — `brew install ffmpeg`. The UI conversion path needs
  it in `$PATH`.
- **`Port 3000 is in use`** — we pin the UI to 3939 in `web/package.json` to
  avoid colliding with other dev servers.
- **Voice sounds off** — hover the card and hit the ✎ pencil to re-record
  with a cleaner take. Longer samples (10 s often beats 5 s) and quieter
  rooms help. The 1.7 B variant has noticeably better prosody.

## Running fully offline

After the very first run (which needs internet to download the model and
build the Next.js font cache), the app is 100 % offline:

| Source | How it's handled |
|---|---|
| Model weights | `snapshot_download` from HuggingFace on first run, cached under `~/.cache/huggingface/hub`. Subsequent runs detect the cache and set `HF_HUB_OFFLINE=1` before importing transformers. |
| `transformers` → HF Hub metadata | `server.py` / `clone.py` resolve `MODEL_ID` to the local snapshot path, so `from_pretrained` receives a directory and short-circuits the Hub probe entirely. |
| Google Fonts | Replaced with a system font stack (`-apple-system`, `SF Pro Text`, `ui-monospace`, …). No `next/font/google` in the codebase. |
| Next.js telemetry | `start.sh` exports `NEXT_TELEMETRY_DISABLED=1`. |

On startup, watch for the `HF_HUB_OFFLINE=1 — model cache hit ... running fully offline` log line. If it says `model not yet cached — first run will download`, let it download once, then restart — after that it's offline.

Verify for yourself:
- **`curl http://localhost:8765/health`** — should return quickly with `load_seconds ≈ 5` on a warm cache
- **`grep -i google /tmp/page.html`** (after `curl http://localhost:3939 > /tmp/page.html`) — should return nothing
- **Airplane mode** — flip it on, run `./start.sh`, and the whole app should work identically
