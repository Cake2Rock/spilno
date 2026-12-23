"""Process one local file without starting the website."""
from argparse import ArgumentParser
import json
from pathlib import Path

from .models import ensure_models
from .pipeline import analyze
from .speech import srt, timestamp


def main():
    parser = ArgumentParser()
    parser.add_argument("recording", type=Path)
    parser.add_argument("--output", type=Path, required=True, help="New output directory")
    parser.add_argument("--audio-only", action="store_true")
    args = parser.parse_args()
    if not args.recording.is_file() or args.output.exists():
        parser.error("Provide a media file and an unused output directory.")
    ensure_models()

    def report(stage, seconds=0, warning="", **_):
        label = "Done" if stage == "done" else f"{stage} {int(seconds)} s"
        print(f"\r{label:<22}{warning}", end="", flush=True)

    result = analyze(args.recording.resolve(), not args.audio_only, report)
    args.output.mkdir(parents=True)
    cues = result["cues"]
    text = "\n".join(f"[{timestamp(c['start'])[:8]}] {c['text']}" for c in cues)
    for name, value in [
        ("lecture.json", json.dumps(result, ensure_ascii=False, indent=2)),
        ("speech.srt", srt(cues)), ("speech.txt", text),
    ]:
        (args.output / name).write_text(value, encoding="utf-8")
    print()


if __name__ == "__main__":
    main()
