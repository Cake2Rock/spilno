import unittest
from types import SimpleNamespace
from unittest.mock import patch

from requests import Timeout

from lecture_tools.youtube import youtube_cues


VIDEO = "abcdefghijk"


def track(language, generated, *segments):
    snippets = [SimpleNamespace(start=t, duration=d, text=s) for t, d, s in segments]
    return SimpleNamespace(language_code=language, is_generated=generated, fetch=lambda: snippets)


class YouTubeTests(unittest.TestCase):
    @patch("youtube_transcript_api.YouTubeTranscriptApi.list")
    def test_prefers_ukrainian_and_returns_playable_cues(self, tracks):
        tracks.return_value = [
            track("en", False, (0, 1, "English")),
            track("uk", True, (0, 1, "Автоматичні")),
            track("uk-UA", False, (3, .5, "Далі"), (1, 3, "<b>Тема</b>\nпари"),
                  (0, 1, "  "), (float("nan"), 1, "Bad time")),
        ]
        self.assertEqual(youtube_cues(VIDEO), [
            {"start": 1, "end": 3, "text": "Тема пари"},
            {"start": 3, "end": 3.5, "text": "Далі"},
        ])
        tracks.return_value = [track("fr", True, (1, 2, "Cours"))]
        self.assertEqual(youtube_cues(VIDEO)[0]["text"], "Cours")

    @patch("youtube_transcript_api.YouTubeTranscriptApi.list")
    def test_rejects_untrusted_input_and_handles_missing_or_restricted_captions(self, tracks):
        for bad_id in (None, "https://youtu.be/" + VIDEO, "1234567890?", "x" * 12):
            with self.assertRaises(ValueError):
                youtube_cues(bad_id)
        tracks.assert_not_called()
        tracks.return_value = []
        with self.assertRaisesRegex(ValueError, "SRT"):
            youtube_cues(VIDEO)
        tracks.side_effect = Timeout("internal error")
        with self.assertRaisesRegex(ValueError, "YouTube") as raised:
            youtube_cues(VIDEO)
        self.assertNotIn("internal", str(raised.exception))
