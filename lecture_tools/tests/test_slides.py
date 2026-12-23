import unittest
from pathlib import Path
from unittest.mock import patch

import numpy as np

from lecture_tools.slides import _append, _canvas, _ocr, _regions, slides


class SlideTests(unittest.TestCase):
    def test_editor_toolbar_and_camera_column_are_excluded(self):
        frame = np.full((720, 1280), 25, dtype=np.uint8)
        frame[60:590, :1050] = 195
        frame[60:160, :1050] = 248
        frame[160:560, 200:920] = 252
        frame[220:245, 280:840] = 10
        frame[200:320, 1120:] = 245
        canvas = _canvas(frame)
        self.assertIsNotNone(canvas)
        self.assertAlmostEqual(canvas.shape[0], 400, delta=10)
        self.assertAlmostEqual(canvas.shape[1], 720, delta=10)
        self.assertIsNone(_canvas(np.full_like(frame, 20)))

    def test_confident_words_are_grouped_as_lines(self):
        # A heading crossing the gutter must not combine the body columns.
        page = np.full((420, 840), 250, dtype=np.uint8)
        page[40:64, 100:740] = 30
        for y in range(120, 364, 36):
            page[y:y+13, 60:385] = 65
            page[y:y+13, 451:780] = 90
        title, left, right = _regions(page)
        self.assertEqual([part.min() for part in (title, left, right)], [30, 65, 90])

        class Reader:
            def SetPageSegMode(self, mode):
                pass

            def SetImageBytes(self, raw, width, height, channels, stride):
                pass

            def GetTSVText(self, page):
                return "\n".join((
                    "5\t1\t1\t1\t1\t1\t8\t8\t45\t18\t96\tМатеріал",
                    "5\t1\t1\t1\t1\t2\t54\t8\t45\t18\t94\tлекції",
                    "5\t1\t1\t1\t1\t3\t82\t8\t45\t18\t12\tnoise",
                    "5\t1\t1\t1\t2\t1\t8\t40\t45\t18\t95\tРозділ",
                ))
        text, score = _ocr(Reader(), np.zeros((240, 320), dtype=np.uint8))
        self.assertEqual(text, "Матеріал лекції\nРозділ")
        self.assertAlmostEqual(score, 0.95, delta=0.01)

    def test_repeated_captures_merge_but_revisiting_a_slide_is_preserved(self):
        results = []
        for start, text, score in (
            (0, "Тема заняття", 0.81), (6, "Тема заняття!", 0.95),
            (12, "Практичний приклад", 0.84), (24, "Тема заняття", 0.91),
        ):
            _append(results, start, start + 6, text, score)
        self.assertEqual(len(results), 3)
        self.assertEqual(results[0], dict(start=0, end=12, text="Тема заняття!", confidence=0.95))

    def test_immediate_cancellation_prevents_opening_video(self):
        def cancel(_seconds):
            raise InterruptedError()
        with patch("lecture_tools.slides._frames") as frames:
            with self.assertRaises(InterruptedError):
                slides(Path("test.mp4"), Path("models"), 30.0, cancel)
            frames.assert_not_called()

    def test_cancellation_during_scan_releases_the_decoder_and_model(self):
        released = []

        def frames(*_):
            try:
                for _ in range(10):
                    yield np.full((360, 640), 20, dtype=np.uint8)
            finally:
                released.append(True)

        def cancel(seconds):
            if seconds >= 3:
                raise ConnectionError("cancelled")

        with (
            patch("lecture_tools.slides._frames", frames),
            patch("lecture_tools.slides.tesserocr.PyTessBaseAPI") as reader,
            self.assertRaises(ConnectionError),
        ):
            slides(Path("test.mp4"), Path("models"), 30.0, cancel)
        self.assertEqual(released, [True])
        reader.return_value.__exit__.assert_called_once()

    def test_only_stable_pages_are_read_and_the_final_page_stops_at_duration(self):
        frame = np.full((360, 640), 250, dtype=np.uint8)
        first = frame.copy()
        first[90:125, 140:500] = 0
        last = frame.copy()
        last[180:215, 140:500] = 0
        progress = []
        with (
            patch("lecture_tools.slides._frames", return_value=(f for f in [first, first, first, frame, last, last, last])),
            patch("lecture_tools.slides.tesserocr.PyTessBaseAPI"),
            patch("lecture_tools.slides._ocr", side_effect=[("Перша сторінка", 0.91), ("Підсумки", 0.87)]) as read,
        ):
            result = slides(Path("test.mp4"), Path("models"), 19.5, progress.append)
        self.assertEqual(read.call_count, 2)
        self.assertEqual([(r["start"], r["end"]) for r in result], [(0, 9), (12, 19.5)])
        self.assertEqual(progress, [0, 3, 6, 9, 12, 15, 18, 19.5])

    def test_zoomed_page_uses_toolbar_rulers_when_no_side_margins_are_visible(self):
        frame = np.full((720, 1280), 25, dtype=np.uint8)
        frame[72:600, 40:1040] = 250
        frame[[110, 180, 550, 556], 40:1040] = 160
        frame[410:538, 200:900] = 0
        page = _canvas(frame)
        self.assertAlmostEqual(page.shape[0], 370, delta=8)
        self.assertGreater(np.count_nonzero(page == 0), 80_000)
