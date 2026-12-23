"""Import an existing public subtitle track. The video stays on YouTube."""
from math import isfinite
import re
from urllib.parse import urlsplit
from xml.etree.ElementTree import ParseError

from requests import RequestException, Session
from youtube_transcript_api import (
    NoTranscriptFound, TranscriptsDisabled, YouTubeTranscriptApi, YouTubeTranscriptApiException,
)

LANGUAGES = {"uk": 0, "en": 1, "ru": 2}
NO_CAPTIONS = "Немає доступних субтитрів YouTube. Імпортуйте файл SRT або VTT."
UNAVAILABLE = "YouTube не надав субтитри. Перевірте доступ до відео або імпортуйте SRT чи VTT."


class PublicSession(Session):
    """Limit the caption client to YouTube metadata and timed text."""

    def send(self, request, **kwargs):
        url = urlsplit(request.url)
        if (url.scheme != "https" or url.netloc != "www.youtube.com"
                or url.path not in {"/watch", "/youtubei/v1/player", "/api/timedtext"}):
            raise RequestException()
        request.headers.pop("Cookie", None)
        kwargs.update(timeout=(5, 15), allow_redirects=False)
        response = super().send(request, **kwargs)
        if response.is_redirect:
            response.close()
            raise RequestException()
        return response


def _priority(track):
    language = track.language_code.lower().split("-")[0]
    return LANGUAGES.get(language, len(LANGUAGES)), track.is_generated


def _fetch(video_id):
    try:
        with PublicSession() as session:
            session.trust_env = False
            tracks = YouTubeTranscriptApi(http_client=session).list(video_id)
            track = min(tracks, key=_priority, default=None)
            return track.fetch() if track else []
    except (NoTranscriptFound, TranscriptsDisabled):
        raise ValueError(NO_CAPTIONS) from None
    except (YouTubeTranscriptApiException, RequestException, ParseError, LookupError,
            TypeError, ValueError, AttributeError):
        raise ValueError(UNAVAILABLE) from None


def _append(by_start, snippet):
    start = round(snippet.start, 3)
    end = round(snippet.start + snippet.duration, 3)
    text = " ".join(re.sub(r"<[^>]*>", "", snippet.text).split())
    if not (isfinite(end) and 0 <= start < end and text):
        return
    if start not in by_start:
        by_start[start] = {"start": start, "end": end, "text": text}
        return
    previous = by_start[start]
    if previous["text"] != text:
        previous["text"] += " " + text
    previous["end"] = max(previous["end"], end)


def youtube_cues(video_id: str) -> list[dict]:
    if not isinstance(video_id, str) or not re.fullmatch(r"[A-Za-z0-9_-]{11}", video_id):
        raise ValueError("Перевірте посилання на відео YouTube.")

    by_start = {}
    for snippet in _fetch(video_id):
        _append(by_start, snippet)
        if len(by_start) > 15_000:
            raise ValueError("Забагато субтитрів. Виберіть коротший запис.")
    if not by_start:
        raise ValueError(NO_CAPTIONS)
    # Automatic captions can overlap. Keep each phrase at its original onset.
    cues = [by_start[t] for t in sorted(by_start)]
    for cue, following in zip(cues, cues[1:]):
        cue["end"] = min(cue["end"], following["start"])
    return cues
