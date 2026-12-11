#!/usr/bin/env python3
"""
Offline neural TTS for Video Forge, based on Kokoro (kokoro-onnx).

Reads a JSON job from stdin:
  {
    "model_dir": "/path/with/kokoro-v1.0.onnx+voices-v1.0.bin",
    "voice": "if_sara", "lang": "it", "speed": 1.0,
    "gap_ms": 380,                 # silence between sentences
    "scenes": [ { "id": "...", "out": "/abs/out.wav", "sentences": ["...", "..."] } ]
  }

Each sentence is synthesized separately, so its exact start/end time in the
final WAV is known. Prints one JSON line per scene:
  {"id": "...", "durationMs": 12345, "sentences": [{"startMs": 0, "endMs": 2100}, ...]}

Install: pip install kokoro-onnx soundfile
Models:  https://github.com/thewh1teagle/kokoro-onnx/releases (model-files-v1.0)
"""
import json
import os
import sys

import numpy as np
import soundfile as sf
from kokoro_onnx import Kokoro

SR = 24000


def trim(samples, threshold=0.004, pad=int(0.03 * SR)):
    """Trim leading/trailing near-silence, keeping a short natural pad."""
    idx = np.where(np.abs(samples) > threshold)[0]
    if len(idx) == 0:
        return samples
    start = max(0, idx[0] - pad)
    end = min(len(samples), idx[-1] + pad)
    return samples[start:end]


def main():
    job = json.load(sys.stdin)
    model_dir = job["model_dir"]
    kokoro = Kokoro(os.path.join(model_dir, "kokoro-v1.0.onnx"),
                    os.path.join(model_dir, "voices-v1.0.bin"))
    voice = job.get("voice", "if_sara")
    lang = job.get("lang", "it")
    speed = float(job.get("speed", 1.0))
    gap = np.zeros(int(SR * job.get("gap_ms", 380) / 1000), dtype=np.float32)

    for scene in job["scenes"]:
        parts, timings, cursor = [], [], 0
        for i, text in enumerate(scene["sentences"]):
            samples, sr = kokoro.create(text, voice=voice, speed=speed, lang=lang)
            assert sr == SR, f"unexpected sample rate {sr}"
            samples = trim(np.asarray(samples, dtype=np.float32))
            if i > 0:
                parts.append(gap)
                cursor += len(gap)
            start = cursor
            parts.append(samples)
            cursor += len(samples)
            timings.append({"startMs": round(start * 1000 / SR), "endMs": round(cursor * 1000 / SR)})

        audio = np.concatenate(parts) if parts else np.zeros(SR // 2, dtype=np.float32)
        peak = float(np.max(np.abs(audio))) or 1.0
        audio = audio * (0.89 / peak)  # normalize to about -1 dBFS
        sf.write(scene["out"], audio, SR, subtype="PCM_16")
        print(json.dumps({"id": scene["id"], "durationMs": round(len(audio) * 1000 / SR),
                          "sentences": timings}), flush=True)


if __name__ == "__main__":
    main()
