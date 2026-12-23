import unittest
from io import BytesIO
import subprocess
import tempfile
from pathlib import Path

import imageio_ffmpeg

import numpy as np

from lecture_tools.alignment import phrases, reconcile, words
from lecture_tools.speech import media_info, srt
from lecture_tools.terms import check_terms
from lecture_tools.windows import RATE, windows


class SpeechTests(unittest.TestCase):
    def test_browser_webm_without_duration_has_usable_timestamps(self):
        with tempfile.TemporaryDirectory() as tmp:
            path = Path(tmp) / "запис.webm"
            path.write_bytes(subprocess.check_output([
                imageio_ffmpeg.get_ffmpeg_exe(), "-v", "error",
                "-f", "lavfi", "-i", "sine=duration=2",
                "-c:a", "libopus", "-f", "webm", "pipe:1",
            ]))
            duration, has_video = media_info(path)
            self.assertAlmostEqual(duration, 2, delta=.1)
            self.assertFalse(has_video)

    def test_no_audio_lost_when_cutting_at_a_pause(self):
        samples = np.full(RATE * 48 + 17, 5000, dtype="<i2")
        samples[12 * RATE:13 * RATE] = 0
        chunks = list(windows(BytesIO(samples.tobytes())))
        self.assertTrue(12 <= chunks[1].start <= 13)
        self.assertEqual(chunks[0].start, 0)
        for left, right in zip(chunks, chunks[1:]):
            self.assertEqual(left.end, right.start)
            self.assertLess(right.origin, right.start)
            self.assertGreater(left.origin + len(left.audio) / RATE, right.start)
        self.assertAlmostEqual(chunks[-1].end, len(samples) / RATE)

    def test_words_punctuation_and_pause(self):
        primary = words([" На", "вч", "ання", ".", ",", " Далі"], [0, .08, .16, .3, .35, 4], 60, 60, 67)
        alternate = words([" На", "вчання", " далі", " зайве"], [0, .1, 4, 7.2], 60, 60, 67)
        cues = phrases(reconcile(primary, alternate), 67)
        self.assertEqual([c["text"] for c in cues], ["Навчання.", "Далі"])
        self.assertEqual(cues[1]["start"], 64)
        self.assertIn("00:01:04,000 --> ", srt(cues))
        self.assertLessEqual(cues[0]["end"], cues[1]["start"])

    def test_silence_and_unusable_tokens(self):
        self.assertEqual(phrases([], 1), [])
        self.assertEqual(words([".", ","], [0, .2], 0, 0, 1), [])

    def test_slide_glossary_is_local_and_keeps_negations(self):
        cues = [{"start": i, "end": i + 1, "text": "Це не правда, тут є під текст."}
                for i in range(2)]
        slide = {"start": 0, "end": 1, "confidence": .94, "text": "Неправда і підтекст"}
        result = check_terms(cues, [slide])
        self.assertEqual(result[0]["text"], "Це не правда, тут є підтекст.")
        self.assertTrue(result[0]["review"])
        self.assertEqual(result[1], cues[1])
