"""Local OCR for stable, light presentation pages in a recorded lecture."""

import os
import re
import subprocess
from collections.abc import Callable, Iterator
from contextlib import closing
from difflib import SequenceMatcher
from pathlib import Path

import imageio_ffmpeg
import numpy as np
import tesserocr

from .speech import INPUT_OPTIONS


STEP = 3
WIDTH, HEIGHT = 1920, 1080


def _frames(path: Path, duration: float) -> Iterator[np.ndarray]:
    # Reference frames are sufficient for slides. Stream one luminance plane at a time.
    command = [
        imageio_ffmpeg.get_ffmpeg_exe(), *INPUT_OPTIONS, "-loglevel", "error",
        "-threads", "3", "-skip_frame", "noref", "-i", str(path),
        "-t", str(duration), "-map", "0:v:0", "-an",
        "-vf", f"fps=1/{STEP}:round=up,scale={WIDTH}:{HEIGHT}:force_original_aspect_ratio=decrease,"
               f"pad={WIDTH}:{HEIGHT}:(ow-iw)/2:(oh-ih)/2",
        "-pix_fmt", "gray", "-f", "rawvideo", "pipe:1",
    ]
    with subprocess.Popen(
        command, stdout=subprocess.PIPE, stderr=subprocess.DEVNULL,
        creationflags=getattr(subprocess, "CREATE_NO_WINDOW", 0),
    ) as process:
        try:
            while raw := process.stdout.read(WIDTH * HEIGHT):
                if len(raw) != WIDTH * HEIGHT:
                    raise ValueError("Отримано неповний кадр відео.")
                yield np.frombuffer(raw, dtype=np.uint8).reshape(HEIGHT, WIDTH)
            if process.wait():
                raise ValueError("Не вдалося декодувати відеодоріжку.")
        finally:
            if process.poll() is None:
                process.kill()


def _span(mask: np.ndarray, gap: int) -> tuple[int, int]:
    """Longest band, allowing small gaps from text and drawings."""
    indices = np.flatnonzero(mask)
    if not len(indices):
        return 0, 0
    breaks = np.flatnonzero(np.diff(indices) > gap + 1) + 1
    widths = np.split(indices, breaks)
    band = max(widths, key=lambda x: x[-1] - x[0])
    return int(band[0]), int(band[-1]) + 1


def _canvas(frame: np.ndarray) -> np.ndarray | None:
    light = frame[::4, ::4] > 220
    h, w = light.shape
    # Sidebars, thumbnails and cameras are generally separated from the main page.
    columns = light[h // 3 : 3 * h // 4].mean(axis=0)
    left, right = _span(columns > 0.45, w // 50)
    if right - left < w * 0.32:
        return None
    if right - left > w * 0.65:
        # At high zoom there are no page margins. A pair of thin full-width
        # separators can still identify the toolbar and the bottom status bar.
        crop = frame[:, left * 4:right * 4]
        separators = (crop[:, ::4] < 225).mean(axis=1) > 0.92
        edges = np.flatnonzero(~separators[:-1] & separators[1:]) + 1
        height = len(crop)
        upper = edges[(edges > height * 0.07) & (edges < height * 0.32)]
        lower = edges[(edges > height * 0.72) & (edges < height * 0.95)]
        if len(upper) >= 2 and upper[-1] - upper[0] > height * 0.04 and len(lower) >= 2:
            return crop[upper[-1] + 3:lower[0]]
    rows = light[:, left:right].mean(axis=1)
    # A white toolbar extends across the grey margins beyond the actual page.
    for margin in (light[:, :left], light[:, right:]):
        if margin.shape[1] > w // 12:
            rows = rows - 0.65 * margin.mean(axis=1)
    top, bottom = _span(rows > 0.32, h // 18)
    if bottom - top < h * 0.26:
        return None
    return frame[top * 4:bottom * 4, left * 4:right * 4]


def _signature(page: np.ndarray) -> np.ndarray:
    # Normalize the comparison grid even if the presenter zooms in or out.
    h, w = page.shape
    y = np.arange(120) * h // 120
    x = np.arange(192) * w // 192
    return page[np.ix_(y, x)] < 175


def _bands(mask):
    """Half-open runs of adjacent pixels in a projection profile."""
    transitions = np.flatnonzero(np.diff(np.r_[False, mask, False]))
    return zip(transitions[::2], transitions[1::2])


def _gutter(ink):
    """Find a clear column separator below the shared title."""
    h, w = ink.shape
    body = ink[h // 3:]
    empty = body.mean(axis=0) < 0.026
    # Permit a narrow cursor or a vertical guide in the whitespace.
    for start, end in _bands(~empty):
        if end - start <= 2:
            empty[start:end] = True
    for lo, hi in sorted(_bands(empty), key=lambda p: p[0] - p[1]):
        if not (0.17 * w < lo and hi < 0.83 * w and 0.014 * w < hi - lo < 0.24 * w):
            continue
        if min(body[:, :lo].mean(), body[:, hi:].mean()) < 0.015:
            continue
        x = (lo + hi) // 2
        title = np.flatnonzero(ink[:h // 3, lo:hi].mean(axis=1) > 0.12)
        if not len(title):
            return x, 0
        # Finish the last line of the heading before splitting the body.
        bottom = title[-1] + 1
        blank = np.flatnonzero(ink[bottom:h // 2].mean(axis=1) < 0.008)
        return x, bottom + blank[0] + 1 if len(blank) else bottom
    return None


def _chart_regions(page, ink):
    """Separate headings and cells around two crossing axes."""
    h, w = ink.shape
    x, y = int(ink.sum(axis=0).argmax()), int(ink.sum(axis=1).argmax())
    if not (0.28 * w < x < 0.72 * w and 0.2 * h < y < 0.8 * h):
        return
    if ink[y].mean() < 0.75 or ink[:, x].mean() < 0.39:
        return
    gaps = list(_bands(ink[:h // 3].mean(axis=1) < 0.008))
    top = max(0, max(gaps, key=lambda p: p[1] - p[0])[1] - 4) if gaps else 0
    if top >= y - 5:
        return
    vertical = max(_bands(ink[:, x]), key=lambda p: p[1] - p[0])
    bottom = vertical[1] if vertical[1] > y + 0.25 * h else h
    if top > 10:
        yield page[:top]
    # Remove light connectors that touch the darker letters on diagrams.
    labels = np.where(page < 72, 0, 255).astype(np.uint8)
    for band in (labels[top:y-2], labels[y+3:bottom]):
        for cell in (band[:, :x-2], band[:, x+2:]):
            width = cell.shape[1]
            spaces = _bands((cell == 0).mean(axis=0) < 0.04)
            center = [(i, j) for i, j in spaces if i > width * 0.25 and j < width * 0.75]
            gap = max(center, key=lambda p: p[1] - p[0], default=(0, 0))
            if gap[1] - gap[0] < width * 0.04:
                yield cell
            else:
                middle = sum(gap) // 2
                yield cell[:, :middle]
                yield cell[:, middle:]
    if h - bottom > 16:
        yield page[bottom:]


def _regions(page):
    """Divide an editor screenshot into independent reading regions."""
    # Do not let the border of the page influence layout analysis.
    original = page
    page = page[:, 4:-4]
    h, w = page.shape
    rule = np.flatnonzero((page[int(h * 0.85):] < 175).mean(axis=1) > 0.90)
    if len(rule):
        page = page[:int(h * 0.85) + rule[0]]
    if (page[h // 2:] < 105).mean() < 0.01:
        # Sparse title pages need single-block OCR. On a light-on-dark
        # diagram the separate shapes are better read one at a time.
        shapes = [(a, b) for a, b in _bands((page < 200).mean(axis=0) > 0.16)
                  if b - a >= w * 0.1]
        if len(shapes) >= 2:
            for a, b in shapes:
                yield page[:, a:b].repeat(2, axis=0).repeat(2, axis=1)
        else:
            yield original
        return
    ink = page < 171
    chart = list(_chart_regions(page, ink))
    if chart:
        yield from chart
        return
    gutter = _gutter(ink)
    if gutter:
        x, y = gutter
        if y > 12 and (y >= h * 0.10 or (page[0] < 180).mean() < 0.05):
            # Enlarge small headings so thin and underlined glyphs survive.
            title = page[:y]
            yield title.repeat(2, axis=0).repeat(2, axis=1) if w < 850 else title
        yield page[y:, :x]
        yield page[y:, x:]
    else:
        yield original


def _read_region(reader, region):
    page = np.pad(region, 12, constant_values=255)
    h, w = page.shape
    reader.SetImageBytes(page.tobytes(), w, h, 1, w)
    lines = {}
    scores = []
    for line in reader.GetTSVText(0).splitlines():
        fields = line.split("\t", 11)
        if len(fields) != 12 or fields[0] != "5":
            continue
        score = float(fields[10])
        word = fields[11].strip()
        if score < 45 or not word or word in {"|", "©", "_", "\\"}:
            continue
        key = tuple(fields[1:5])
        lines.setdefault(key, []).append(word)
        scores.append(score)
    return [" ".join(words) for words in lines.values()], scores


def _refine_column(reader, region, lines, scores):
    """Compare two scales of the same column without moving its line breaks."""
    enlarged = region.repeat(2, axis=0).repeat(2, axis=1)
    other, confidence = _read_region(reader, enlarged)
    original = " ".join(lines).split()
    alternate = " ".join(other).split()
    if len(original) != len(scores) or len(alternate) != len(confidence):
        return lines
    # Use lookalikes as anchors, otherwise a repeated short word can make
    # the sequence matcher skip the very pair we want to compare.
    def anchors(tokens):
        return ["з" if word == "3" else word for word in tokens]

    matches = SequenceMatcher(None, anchors(original), anchors(alternate), autojunk=False)
    for tag, a, b, c, d in matches.get_opcodes():
        if b - a != d - c:
            continue
        for i, j in zip(range(a, b), range(c, d)):
            old, new = original[i], alternate[j]
            if old == new:
                continue
            if old == "ї" and new in {"і", "i"} and confidence[j] > 80:
                original[i] = "і"
                scores[i] = confidence[j]
                continue
            if confidence[j] < 85 or confidence[j] <= scores[i]:
                continue
            # Never replace a number in a list, a formula or a date.
            preposition = (old == "3" and new == "з" and 0 < i < len(original)-1
                           and original[i-1][-1].isalpha() and original[i+1][0].islower())
            if not preposition and (not old.isalpha() or not new.isalpha()
                                    or SequenceMatcher(None, old, new).ratio() < .75):
                continue
            original[i] = new
            scores[i] = confidence[j]
    words = iter(original)
    return [" ".join(next(words) for _ in line.split()) for line in lines]


def _ocr(reader, page: np.ndarray) -> tuple[str, float]:
    sections, scores = [], []
    regions = list(_regions(page))
    # Use native document layout for ordinary lists, one block for a cropped
    # column. Automatic page segmentation often skips oversized title text.
    auto = len(regions) == 1 and (page < 105).mean() > 0.01
    reader.SetPageSegMode(tesserocr.PSM.AUTO if auto else tesserocr.PSM.SINGLE_BLOCK)
    for region in regions:
        lines, values = _read_region(reader, region)
        if 2 <= len(regions) <= 3 and len(values) >= 15 and region.shape[1] < 750:
            lines = _refine_column(reader, region, lines, values)
        # A leading hollow bullet is often recognized as the Cyrillic letter о.
        body = "\n".join(line for line in lines if any(c.isalnum() for c in line))
        body = re.sub(r"(?m)^\|(?=\w)", "", body)
        body = re.sub(r"(?m)^[оОoO] +(?=[А-ЯІЄЇҐA-Z])", "\n", body).strip()
        if re.search(r"[а-яіїєґ]", body) and (region[0] < 155).mean() > 0.01:
            # A half-visible line at the viewport edge is often OCR noise.
            body = re.sub(r"^[A-Z ]{6,}\n", "", body)
        if sum(c.isalpha() for c in body) >= 4:
            sections.append(body)
            scores.extend(values)
    text = "\n\n".join(sections)
    if sum(c.isalpha() for c in text) < 8:
        return "", 0.0
    return text, round(sum(scores) / (100 * len(scores)), 3)


def _same_page(first: str, second: str) -> bool:
    def trigrams(value):
        clean = re.sub(r"\W+", " ", value.casefold()).strip()
        return {clean[i:i+3] for i in range(len(clean) - 2)}

    a, b = trigrams(first), trigrams(second)
    return len(a & b) >= 0.85 * max(1, min(len(a), len(b)))


def _append(result: list[dict], start: float, end: float, text: str, confidence: float):
    if not text or end <= start:
        return
    if result and start - result[-1]["end"] <= 4 * STEP:
        last = result[-1]
        if _same_page(last["text"], text):
            last["end"] = end
            # Prefer a clear reading over a longer capture with editor chrome.
            if len(text) * confidence**3 >= len(last["text"]) * last["confidence"]**3:
                last.update(text=text, confidence=confidence)
            return
    result.append(dict(start=start, end=end, text=text, confidence=confidence))


def _short_page(reader, results, page, start, end):
    """Rescue brief pages during fast slide changes, not arbitrary camera frames."""
    if page is None or not results or start - results[-1]["end"] > 6 * STEP:
        return
    # Only inspect mostly white, text-rich frames close to a confirmed page.
    sample = page[::4, ::4]
    if (sample > 220).mean() < 0.62 or not 0.016 < (sample < 130).mean() < 0.20:
        return
    text, confidence = _ocr(reader, page)
    if confidence >= 0.88 and len(re.findall(r"[^\W\d_]{3,}", text)) >= 10:
        _append(results, start, end, text, confidence)


def slides(path: Path, models: Path, duration: float, progress: Callable[[float], None]) -> list[dict]:
    """Return slide intervals in seconds. Cancellation closes FFmpeg and the OCR model."""
    progress(0.0)
    if duration <= 0:
        return []
    try:
        # Native Windows builds can reject Unicode in absolute directory names.
        tessdata = os.path.relpath(models)
    except ValueError:
        tessdata = str(models.resolve())
    results = []
    previous = None
    pending = None
    start = 0.0
    read_page = False
    with tesserocr.PyTessBaseAPI(path=tessdata, lang="ukr+eng") as reader:
        with closing(_frames(path, duration)) as frames:
            for index, frame in enumerate(frames):
                at = float(index * STEP)
                if at >= duration:
                    break
                if index:
                    progress(at)
                page = _canvas(frame)
                if page is None:
                    _short_page(reader, results, pending, start, at)
                    pending = None
                    previous = None
                    continue
                signature = _signature(page)
                if previous is None or np.mean(signature != previous) > 0.025:
                    _short_page(reader, results, pending, start, at)
                    start, previous, read_page = at, signature, False
                    if duration >= 2 * STEP:
                        pending = page
                        continue
                pending = None
                end = min(duration, at + STEP)
                if not read_page:
                    text, confidence = _ocr(reader, page)
                    _append(results, start, end, text, confidence)
                    read_page = True
                elif results and results[-1]["end"] == at:
                    results[-1]["end"] = end
        _short_page(reader, results, pending, start, duration)
    progress(duration)
    return results
