"""FastAPI sidecar that holds the Qwen3-TTS model in memory.

The Next.js frontend in `web/` proxies to this server. The model is loaded
once on startup (~5 s from a warm cache on Apple Silicon) and reused for
every request. A single asyncio lock serializes generation since the model
is not thread-safe.

Run:
    source .venv/bin/activate
    python server.py
    # or: uvicorn server:app --host 127.0.0.1 --port 8765
"""

from __future__ import annotations

import os
from pathlib import Path

MODEL_ID = os.environ.get("QWEN3_TTS_MODEL", "Qwen/Qwen3-TTS-12Hz-0.6B-Base")


def _hf_cache_dir_for(model_id: str) -> Path:
    hf_home = os.environ.get("HF_HOME")
    base = Path(hf_home) if hf_home else Path.home() / ".cache" / "huggingface"
    return base / "hub" / f"models--{model_id.replace('/', '--')}"


def _is_model_cached(model_id: str) -> bool:
    d = _hf_cache_dir_for(model_id)
    if not d.is_dir():
        return False
    snapshots = d / "snapshots"
    if not snapshots.is_dir():
        return False
    return any(p.is_dir() and any(p.iterdir()) for p in snapshots.iterdir())


# Must be set BEFORE importing transformers / qwen_tts. When the model is
# already on disk we force-offline both libraries so nothing pings HuggingFace
# Hub — not even a metadata check. First run (no cache yet) still downloads.
_MODEL_CACHED = _is_model_cached(MODEL_ID)
if _MODEL_CACHED:
    os.environ.setdefault("HF_HUB_OFFLINE", "1")
    os.environ.setdefault("TRANSFORMERS_OFFLINE", "1")

import asyncio
import io
import logging
import time
from contextlib import asynccontextmanager
from typing import Optional

import numpy as np
import soundfile as sf
import torch
import uvicorn
from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import Response
from huggingface_hub import snapshot_download
from pydantic import BaseModel, Field
from qwen_tts import Qwen3TTSModel

logging.basicConfig(level=logging.INFO, format="%(asctime)s [%(levelname)s] %(message)s")
log = logging.getLogger("qwen3-tts-server")

ROOT = Path(__file__).resolve().parent

# Resolve the model id to an actual directory on disk. Passing a local path
# (instead of the "org/name" id) makes transformers short-circuit its
# `is_base_mistral` hub probe, which otherwise fails under HF_HUB_OFFLINE=1.
# snapshot_download respects offline mode when the cache already exists.
MODEL_LOCAL_PATH = snapshot_download(MODEL_ID)

if _MODEL_CACHED:
    log.info("HF_HUB_OFFLINE=1 — model cache hit at %s, running fully offline", MODEL_LOCAL_PATH)
else:
    log.info("model downloaded to %s", MODEL_LOCAL_PATH)


class GenerateRequest(BaseModel):
    ref_audio_path: str = Field(..., description="Absolute path to reference WAV inside this project")
    ref_text: str = Field(..., min_length=1)
    text: str = Field(..., min_length=1, max_length=2000)
    language: str = "English"


class HealthResponse(BaseModel):
    status: str
    model_id: str
    device: Optional[str]
    dtype: Optional[str]
    loaded: bool
    load_seconds: Optional[float]


state: dict = {
    "model": None,
    "device": None,
    "dtype": None,
    "load_seconds": None,
    "lock": None,
}


def pick_device() -> str:
    if torch.backends.mps.is_available():
        return "mps"
    if torch.cuda.is_available():
        return "cuda:0"
    return "cpu"


def load_model() -> None:
    device = pick_device()
    dtype = torch.bfloat16 if device != "cpu" else torch.float32
    log.info("Loading %s on %s (%s)", MODEL_ID, device, dtype)
    t0 = time.time()
    model = Qwen3TTSModel.from_pretrained(
        MODEL_LOCAL_PATH,
        device_map=device,
        dtype=dtype,
        attn_implementation="sdpa",
    )
    elapsed = time.time() - t0
    state["model"] = model
    state["device"] = device
    state["dtype"] = str(dtype)
    state["load_seconds"] = round(elapsed, 2)
    log.info("Model loaded in %.1fs", elapsed)


@asynccontextmanager
async def lifespan(app: FastAPI):
    state["lock"] = asyncio.Lock()
    await asyncio.get_running_loop().run_in_executor(None, load_model)
    yield
    state["model"] = None


app = FastAPI(title="Qwen3-TTS local server", lifespan=lifespan)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:3939", "http://127.0.0.1:3939"],
    allow_methods=["GET", "POST", "OPTIONS"],
    allow_headers=["*"],
)


@app.get("/health", response_model=HealthResponse)
async def health() -> HealthResponse:
    return HealthResponse(
        status="ok" if state["model"] is not None else "loading",
        model_id=MODEL_ID,
        device=state["device"],
        dtype=state["dtype"],
        loaded=state["model"] is not None,
        load_seconds=state["load_seconds"],
    )


def _resolve_safe_path(p: str) -> Path:
    """Resolve a path and ensure it lives inside the project root.

    Prevents the Next.js layer from accidentally pointing the server at
    arbitrary files on disk.
    """
    path = Path(p).expanduser().resolve()
    try:
        path.relative_to(ROOT)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=f"path outside project root: {p}") from exc
    if not path.is_file():
        raise HTTPException(status_code=404, detail=f"file not found: {p}")
    return path


def _run_generation(req: GenerateRequest, ref_path: Path) -> tuple[np.ndarray, int]:
    model: Qwen3TTSModel = state["model"]
    wavs, sr = model.generate_voice_clone(
        text=req.text,
        language=req.language,
        ref_audio=str(ref_path),
        ref_text=req.ref_text,
    )
    return wavs[0], sr


@app.post("/generate")
async def generate(req: GenerateRequest) -> Response:
    if state["model"] is None:
        raise HTTPException(status_code=503, detail="model still loading")

    ref_path = _resolve_safe_path(req.ref_audio_path)
    log.info(
        "generate text=%d chars lang=%s ref=%s",
        len(req.text),
        req.language,
        ref_path.name,
    )

    async with state["lock"]:
        t0 = time.time()
        loop = asyncio.get_running_loop()
        wav, sr = await loop.run_in_executor(None, _run_generation, req, ref_path)
        gen_seconds = time.time() - t0

    duration = len(wav) / sr
    log.info("generated %.2fs audio in %.1fs (%.1fx realtime)", duration, gen_seconds, duration / gen_seconds)

    buf = io.BytesIO()
    sf.write(buf, wav, sr, format="WAV", subtype="PCM_16")
    buf.seek(0)

    return Response(
        content=buf.read(),
        media_type="audio/wav",
        headers={
            "X-Generation-Seconds": f"{gen_seconds:.3f}",
            "X-Duration-Seconds": f"{duration:.3f}",
            "X-Sample-Rate": str(sr),
        },
    )


if __name__ == "__main__":
    uvicorn.run(
        "server:app",
        host="127.0.0.1",
        port=8765,
        reload=False,
        log_level="info",
    )
