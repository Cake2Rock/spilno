"""Decode mono speech in bounded chunks, with absolute timestamps in seconds."""
from contextlib import contextmanager
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
import re
import subprocess

import imageio_ffmpeg
import numpy as np

from .alignment import phrases, reconcile, words
from .windows import RATE, windows

PADDING = int(.4 * RATE)
# Only self-contained local media. Do not follow URLs or playlist references.
INPUT_OPTIONS = [
    "-nostdin", "-protocol_whitelist", "file",
    "-format_whitelist", "mov,matroska,webm,avi,mp3,wav,flac,ogg,aac,asf,mpeg,mpegts",
]


def _packet_duration(path: Path):
    # Browser MediaRecorder often writes WebM without a duration field.
    probe = subprocess.run(
        [imageio_ffmpeg.get_ffmpeg_exe(), *INPUT_OPTIONS, "-loglevel", "error",
         "-i", str(path), "-progress", "pipe:1", "-map", "0:a:0",
         "-t", "21601", "-c", "copy", "-f", "null", "-"],
        stdout=subprocess.PIPE, stderr=subprocess.DEVNULL, timeout=90,
    )
    stamps = re.findall(rb"out_time_us=(\d+)", probe.stdout)
    if probe.returncode or not stamps:
        raise ValueError("Не вдалося визначити тривалість запису.")
    return int(stamps[-1]) / 1_000_000


def media_info(path: Path):
    info = subprocess.run(
        [imageio_ffmpeg.get_ffmpeg_exe(), "-hide_banner", *INPUT_OPTIONS, "-i", str(path)],
        capture_output=True, timeout=30, encoding="utf-8", errors="replace",
    ).stderr
    match = re.search(r"Duration: (\d+):(\d+):([\d.]+)", info)
    if not re.search(r"Stream #.*: Audio:", info):
        raise ValueError("Не вдалося прочитати звукову доріжку. Спробуйте MP4 або WAV.")
    video = bool(re.search(r"Stream #.*: Video: (?!.*attached pic)", info))
    if not match:
        return _packet_duration(path), video
    h, m, s = map(float, match.groups())
    return h * 3600 + m * 60 + s, video


@contextmanager
def audio_pipe(path: Path):
    cmd = [
        imageio_ffmpeg.get_ffmpeg_exe(), "-v", "error", *INPUT_OPTIONS, "-i", str(path),
        "-map", "0:a:0", "-vn", "-ac", "1", "-ar", str(RATE), "-f", "s16le", "pipe:1",
    ]
    with subprocess.Popen(cmd, stdout=subprocess.PIPE, stderr=subprocess.DEVNULL) as process:
        try:
            yield process.stdout
            if process.wait(timeout=20):
                raise ValueError("Не вдалося декодувати аудіо.")
        finally:
            if process.poll() is None:
                process.kill()


def decoder(folder: Path, file: str):
    import sherpa_onnx

    return sherpa_onnx.OfflineRecognizer.from_nemo_ctc(
        model=str(folder / file), tokens=str(folder / "tokens.txt"),
        num_threads=4, sample_rate=RATE, decoding_method="greedy_search",
    )


def decode(model, audio, window):
    stream = model.create_stream()
    stream.accept_waveform(RATE, audio)
    model.decode_stream(stream)
    result = stream.result
    return words(result.tokens, result.timestamps,
                 window.origin - PADDING / RATE, window.start, window.end)


def recognize(path: Path, models: Path, progress):
    primary = decoder(models, "model.onnx")
    alternate = decoder(models / "giga", "model.int8.onnx")
    cues = []
    with audio_pipe(path) as pipe, ThreadPoolExecutor(max_workers=1) as executor:
        for window in windows(pipe):
            chunk = []
            if len(window.audio) >= RATE // 5 and np.max(np.abs(window.audio)) > .001:
                # Context protects words at the cut. Silence gives both CTC
                # decoders room for initial/final tokens, including on short clips.
                audio = np.pad(window.audio, PADDING)
                other = executor.submit(decode, alternate, audio, window)
                first = decode(primary, audio, window)
                chunk = phrases(reconcile(first, other.result()), window.end)
                cues.extend(chunk)
            progress(window.end, chunk)
    return cues


def timestamp(seconds: float):
    hours, rest = divmod(round(seconds * 1000), 3600000)
    minutes, rest = divmod(rest, 60000)
    seconds, ms = divmod(rest, 1000)
    return f"{hours:02}:{minutes:02}:{seconds:02},{ms:03}"


def srt(cues):
    return "\n".join(
        f"{i}\n{timestamp(c['start'])} --> {timestamp(c['end'])}\n{c['text']}\n"
        for i, c in enumerate(cues, 1)
    )
