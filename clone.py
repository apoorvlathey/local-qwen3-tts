"""Clone a voice with Qwen3-TTS (0.6B Base) on Apple Silicon.

Two ways to point at a reference voice:

1. Use a voice from the UI's library (voices/<slug>/):
    python clone.py --voice my-voice --text "What I want said." --out out.wav

2. Supply ad-hoc audio + transcript:
    python clone.py \
        --ref-audio samples/me.wav \
        --ref-text "transcript of me.wav" \
        --text "What I want said." \
        --out out.wav

Pass --language to override (English, Chinese, French, German, Russian,
Italian, Spanish, Portuguese, Japanese, Korean). If --voice is used, the
language defaults to the one stored with the voice.
"""

import argparse
import json
import os
import sys
import time
from pathlib import Path

MODEL_ID = "Qwen/Qwen3-TTS-12Hz-0.6B-Base"
ROOT = Path(__file__).resolve().parent
VOICES_DIR = ROOT / "voices"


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
# already cached, force-offline both libraries so nothing touches the network.
if _is_model_cached(MODEL_ID):
    os.environ.setdefault("HF_HUB_OFFLINE", "1")
    os.environ.setdefault("TRANSFORMERS_OFFLINE", "1")

import soundfile as sf  # noqa: E402
import torch  # noqa: E402
from huggingface_hub import snapshot_download  # noqa: E402
from qwen_tts import Qwen3TTSModel  # noqa: E402

# Resolve the model id to a local directory so transformers short-circuits
# its `is_base_mistral` hub probe (which otherwise fails under HF_HUB_OFFLINE).
MODEL_LOCAL_PATH = snapshot_download(MODEL_ID)


def pick_device() -> str:
    if torch.backends.mps.is_available():
        return "mps"
    if torch.cuda.is_available():
        return "cuda:0"
    return "cpu"


def load_model(device: str) -> Qwen3TTSModel:
    dtype = torch.bfloat16 if device != "cpu" else torch.float32
    print(f"Loading {MODEL_ID} on {device} ({dtype})...")
    t0 = time.time()
    model = Qwen3TTSModel.from_pretrained(
        MODEL_LOCAL_PATH,
        device_map=device,
        dtype=dtype,
        attn_implementation="sdpa",
    )
    print(f"Loaded in {time.time() - t0:.1f}s")
    return model


def resolve_voice(
    voice: str | None,
    ref_audio: str | None,
    ref_text: str | None,
    language: str | None,
) -> tuple[str, str, str]:
    """Return (ref_audio_path, ref_text, language) from either --voice or ad-hoc args."""
    if voice:
        voice_dir = VOICES_DIR / voice
        if not voice_dir.is_dir():
            available = sorted(p.name for p in VOICES_DIR.glob("*") if p.is_dir()) if VOICES_DIR.is_dir() else []
            hint = f" Available: {', '.join(available)}" if available else " (library is empty — create one via the web UI)"
            print(f"error: voice '{voice}' not found in {VOICES_DIR}.{hint}", file=sys.stderr)
            sys.exit(2)
        ref_path = voice_dir / "ref.wav"
        transcript_path = voice_dir / "transcript.txt"
        meta_path = voice_dir / "meta.json"
        if not ref_path.is_file() or not transcript_path.is_file():
            print(f"error: voice '{voice}' is missing ref.wav or transcript.txt", file=sys.stderr)
            sys.exit(2)
        text = transcript_path.read_text(encoding="utf-8").strip()
        lang = language
        if not lang and meta_path.is_file():
            try:
                lang = json.loads(meta_path.read_text(encoding="utf-8")).get("language")
            except json.JSONDecodeError:
                lang = None
        return str(ref_path), text, lang or "English"

    if not ref_audio or not ref_text:
        print("error: either --voice <slug> or both --ref-audio and --ref-text are required", file=sys.stderr)
        sys.exit(2)
    return ref_audio, ref_text, language or "English"


def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--voice", help="Use a saved voice from voices/<slug>/")
    ap.add_argument("--ref-audio", help="Path to reference WAV (3+ sec)")
    ap.add_argument("--ref-text", help="Transcript of the reference audio")
    ap.add_argument("--text", required=True, help="Text to synthesize in the cloned voice")
    ap.add_argument("--out", default="output.wav", help="Output WAV path")
    ap.add_argument("--language", default=None, help="Override language (English, Chinese, ...)")
    ap.add_argument("--device", default=None, help="Override device (mps/cpu/cuda:0)")
    args = ap.parse_args()

    ref_audio, ref_text, language = resolve_voice(args.voice, args.ref_audio, args.ref_text, args.language)

    device = args.device or pick_device()
    model = load_model(device)

    print(f"Generating ({len(args.text)} chars) in {language}...")
    t0 = time.time()
    wavs, sr = model.generate_voice_clone(
        text=args.text,
        language=language,
        ref_audio=ref_audio,
        ref_text=ref_text,
    )
    dur = len(wavs[0]) / sr
    print(f"Synthesized {dur:.1f}s of audio in {time.time() - t0:.1f}s ({sr} Hz)")

    sf.write(args.out, wavs[0], sr)
    print(f"Wrote {args.out}")


if __name__ == "__main__":
    main()
