"""End-to-end smoke test: download model, generate from the official sample.

Run with the venv active:
    python smoke_test.py
"""

import time

import soundfile as sf
import torch
from qwen_tts import Qwen3TTSModel

MODEL_ID = "Qwen/Qwen3-TTS-12Hz-0.6B-Base"
REF_AUDIO = "samples/test_ref.wav"
REF_TEXT = (
    "Hello there. This is a test recording used as a reference voice for "
    "cloning. I am speaking clearly into the microphone."
)
TEXT = "Hello from Qwen3 TTS running locally on an Apple Silicon Mac."

device = "mps" if torch.backends.mps.is_available() else "cpu"
dtype = torch.bfloat16 if device == "mps" else torch.float32

print(f"device={device} dtype={dtype}")
t0 = time.time()
model = Qwen3TTSModel.from_pretrained(
    MODEL_ID, device_map=device, dtype=dtype, attn_implementation="sdpa"
)
print(f"loaded in {time.time() - t0:.1f}s")

t0 = time.time()
wavs, sr = model.generate_voice_clone(
    text=TEXT, language="English", ref_audio=REF_AUDIO, ref_text=REF_TEXT
)
print(f"generated in {time.time() - t0:.1f}s, sr={sr}, samples={len(wavs[0])}")

sf.write("smoke_out.wav", wavs[0], sr)
print("wrote smoke_out.wav")
