"""Word timings for a voice-over, in @remotion/captions "Caption" format.

Usage: ..\\.venv\\Scripts\\python.exe words.py <audio> <out.json> [language] [hint] [model]
hint = brand names / places, so Whisper spells them right ("Demo Clinic, City Name").
Audio is decoded with ffmpeg (faster-whisper's own decoder breaks with new PyAV).
"""
import json
import os
import subprocess
import sys

import numpy as np
from faster_whisper import WhisperModel

audio, out = sys.argv[1], sys.argv[2]
lang = (sys.argv[3] if len(sys.argv) > 3 else "") or None
hint = (sys.argv[4] if len(sys.argv) > 4 else "") or None

pcm = subprocess.run(["ffmpeg", "-v", "error", "-i", audio, "-ac", "1", "-ar", "16000", "-f", "s16le", "-"],
                     capture_output=True, check=True).stdout
wav = np.frombuffer(pcm, np.int16).astype(np.float32) / 32768.0

size = (sys.argv[5] if len(sys.argv) > 5 else "") or ("medium" if lang in ("gu", "hi", "mr") else "small")
model = WhisperModel(size, device="cpu", compute_type="int8", cpu_threads=os.cpu_count() or 4)
segments, info = model.transcribe(wav, language=lang, word_timestamps=True, vad_filter=False, initial_prompt=hint)

captions = []
for seg in segments:
    for w in seg.words or []:
        text = w.word if w.word.startswith(" ") else " " + w.word
        captions.append({
            "text": text,
            "startMs": round(w.start * 1000),
            "endMs": round(w.end * 1000),
            "timestampMs": round((w.start + w.end) * 500),
            "confidence": round(float(w.probability), 3),
        })

with open(out, "w", encoding="utf-8") as fh:
    json.dump(captions, fh, ensure_ascii=False, indent=1)
print(f"   {len(captions)} words ({info.language}) -> {os.path.basename(out)}")
