"""Stream a downloadable, publicly shared recording without Google credentials."""
from collections.abc import Callable
from contextlib import contextmanager
from dataclasses import dataclass
from http.client import HTTPException
import re
from urllib.error import HTTPError
from urllib.parse import urlencode, urlsplit
from urllib.request import HTTPRedirectHandler, build_opener


DOWNLOAD = "https://drive.usercontent.google.com/download"
SUPPORTED = {
    "video/mp4", "video/quicktime", "video/webm", "video/x-matroska",
    "audio/mp4", "audio/mpeg", "audio/ogg", "audio/flac", "audio/wav", "audio/webm",
}
ALIASES = {
    "audio/x-wav": "audio/wav", "audio/x-flac": "audio/flac", "audio/mp3": "audio/mpeg",
    "audio/x-m4a": "audio/mp4", "video/x-m4v": "video/mp4",
}
UNAVAILABLE = (
    "Google Диск не надав файл. Перевірте доступ і дозвіл на завантаження. "
    "Якщо потрібен вхід або підтвердження, виберіть запис з комп’ютера."
)


@dataclass(frozen=True)
class DriveMedia:
    content_type: str
    size: int | None
    read: Callable[[int], bytes]


class DriveRedirect(HTTPRedirectHandler):
    max_redirections = 3

    def redirect_request(self, req, fp, code, msg, headers, newurl):
        target = urlsplit(newurl)
        if target.scheme != "https" or (target.netloc, target.path) not in {
            ("drive.usercontent.google.com", "/download"), ("drive.google.com", "/uc")
        }:
            return None
        return super().redirect_request(req, fp, code, msg, headers, newurl)


def _connect(file_id, resource_key):
    if not isinstance(file_id, str) or not re.fullmatch(r"[A-Za-z0-9_-]{10,200}", file_id):
        raise ValueError("Вкажіть посилання на один файл Google Диска.")
    if not isinstance(resource_key, str) or not re.fullmatch(r"[A-Za-z0-9_-]{0,200}", resource_key):
        raise ValueError("Перевірте посилання на запис із Google Диска.")
    query = {"id": file_id, "export": "download"}
    if resource_key:
        query["resourcekey"] = resource_key
    try:
        return build_opener(DriveRedirect()).open(DOWNLOAD + "?" + urlencode(query), timeout=30)
    except HTTPError as exc:
        exc.close()
        if exc.code == 429:
            raise ValueError("Google Диск обмежив завантаження. Спробуйте пізніше.") from None
        raise ValueError(UNAVAILABLE) from None
    except (OSError, HTTPException, ValueError):
        raise ValueError("Немає зв’язку з Google Диском. Спробуйте пізніше.") from None


@contextmanager
def open_drive(file_id: str, resource_key: str = ""):
    with _connect(file_id, resource_key) as source:
        kind = source.headers.get_content_type()
        if source.status != 200 or kind == "text/html":
            raise ValueError(UNAVAILABLE)
        kind = ALIASES.get(kind, kind)
        if kind not in SUPPORTED:
            raise ValueError("Оберіть посилання на відео або аудіофайл, наприклад MP4 чи MP3.")
        length = source.headers.get("Content-Length")
        if length is not None and not re.fullmatch(r"[0-9]{1,20}", length):
            raise ValueError(UNAVAILABLE)
        yield DriveMedia(kind, int(length) if length is not None else None, source.read)
