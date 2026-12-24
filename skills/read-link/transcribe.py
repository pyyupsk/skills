# /// script
# requires-python = ">=3.10,<3.14"
# dependencies = ["faster-whisper==1.2.1", "av<17"]
# ///
"""Usage: uv run --script transcribe.py <media> <model> [language]. Prints JSON."""

import json
import sys

from faster_whisper import WhisperModel

media, model, *language = sys.argv[1:]
segments, info = WhisperModel(model, device="cpu", compute_type="int8").transcribe(
    media,
    language=language[0] if language else None,
    vad_filter=True,
    condition_on_previous_text=False,
    # A retry on unclear speech takes up to 10 times longer and returns made-up words.
    temperature=0.0,
)
lines = [
    {"at": s.start, "end": s.end, "text": s.text.strip(), "ratio": s.compression_ratio}
    for s in segments
]
print(json.dumps({"language": info.language, "sure": info.language_probability, "lines": lines}))
