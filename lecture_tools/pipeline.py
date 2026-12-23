from .models import DIRECTORY
from .speech import media_info, recognize
from .terms import check_terms


def analyze(path, with_slides, emit):
    duration, video = media_info(path)
    if not 0 < duration <= 6 * 3600:
        raise ValueError("Виберіть запис тривалістю до 6 годин.")
    scan = video and with_slides
    emit(stage="speech", duration=duration, scanned=scan, seconds=0, cues=[])

    def append(seconds, chunk):
        emit(stage="speech", seconds=seconds, cues=chunk)

    cues = recognize(path, DIRECTORY, append)
    frames = []
    warning = ""
    if scan:
        def report(seconds):
            emit(stage="slides", seconds=seconds)

        report(0)
        try:
            from .slides import slides

            frames = slides(path, DIRECTORY, duration, report)
        except ConnectionError:
            raise
        except Exception:
            # Audio is still usable if a video codec or OCR engine fails.
            warning = "Не вдалося обробити слайди. Текст мовлення збережено."
    if not cues and not frames:
        raise ValueError("Мовлення не розпізнано. Перевірте звук і мову запису.")
    if frames:
        cues = check_terms(cues, frames)
    emit(stage="done", slides=frames, cues=cues, warning=warning)
    return {"cues": cues, "slides": frames, "duration": duration}
