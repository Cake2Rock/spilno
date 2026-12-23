"""Read a speech stream in overlapping windows with disjoint ownership intervals."""
from dataclasses import dataclass

import numpy as np

RATE = 16_000
CONTEXT = RATE
LOW = 9 * RATE
HIGH = 16 * RATE
STEP = RATE // 50


@dataclass(frozen=True)
class Window:
    audio: np.ndarray
    origin: float
    start: float
    end: float


def pause(samples):
    """Prefer the interior of a long quiet interval to a single quiet instant."""
    frames = samples[:HIGH].reshape(-1, STEP)
    power = np.mean(frames * frames, axis=1)
    quiet = power < max(2e-7, np.percentile(power, 92) * .001)
    edges = np.diff(np.r_[False, quiet, False].astype(int))
    candidates = []
    for lo, hi in zip(np.where(edges == 1)[0], np.where(edges == -1)[0]):
        middle = (lo + hi) * STEP // 2
        if LOW <= middle and hi - lo >= 7:
            candidates.append((min(hi - lo, 40), middle))
    if candidates:
        return max(candidates)[1]
    energy = np.convolve(power, np.ones(9), "same")
    return LOW + int(np.argmin(energy[LOW // STEP:-5])) * STEP


def windows(pipe):
    offset = 0
    previous = pending = b""
    capacity = 2 * (HIGH + CONTEXT)
    while True:
        pending += pipe.read(capacity - len(pending))
        if not pending:
            return
        samples = np.frombuffer(previous + pending, dtype="<i2").astype(np.float32) / 32768
        left = len(previous) // 2
        count = len(pending) // 2
        cut = pause(samples[left:]) if len(pending) == capacity else count
        yield Window(samples[:left + cut + CONTEXT], (offset-left)/RATE,
                     offset/RATE, (offset + cut)/RATE)
        offset += cut
        previous, pending = pending[2 * max(0, cut - CONTEXT):2 * cut], pending[2 * cut:]
