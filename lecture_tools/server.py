"""One transfer at a time. Only the local demo may request a lecture or an import."""
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
import json
from pathlib import Path
from tempfile import TemporaryDirectory
from threading import Lock

from .models import ensure_models
from .pipeline import analyze
from .drive import open_drive
from .youtube import youtube_cues

HOST = "127.0.0.1"
PORT = 8898
ORIGINS = {"http://127.0.0.1:8897", "http://localhost:8897"}
MAX_SIZE = 4 * 1024 ** 3
BUSY = Lock()


class Handler(BaseHTTPRequestHandler):
    timeout = 90
    server_version = "Spilno"
    responded = False

    def allow(self):
        if (self.headers.get("Host") != f"{HOST}:{PORT}"
                or self.headers.get("Origin") not in ORIGINS):
            self.send_error(403)
            return False
        return True

    def respond(self, status, media=None):
        self.responded = True
        if media is not None:
            self.protocol_version = "HTTP/1.1"
            self.close_connection = True
        self.send_response(status)
        self.send_header("Access-Control-Allow-Origin", self.headers["Origin"])
        self.send_header("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
        self.send_header("Access-Control-Allow-Headers", "Content-Type, X-Spilno")
        self.send_header("Cache-Control", "no-store")
        self.send_header("X-Content-Type-Options", "nosniff")
        if media is None:
            self.send_header("Content-Type", "application/x-ndjson; charset=utf-8")
        else:
            self.send_header("Connection", "close")
            self.send_header("Content-Type", media.content_type)
            if media.size is None:
                self.send_header("Transfer-Encoding", "chunked")
            else:
                self.send_header("Content-Length", str(media.size))
        self.end_headers()

    def stream_media(self, media):
        """End incomplete downloads without accepting them as a valid file."""
        if media.size is not None and not 0 < media.size <= MAX_SIZE:
            return self.respond(413)
        self.respond(200, media)
        remaining = media.size if media.size is not None else MAX_SIZE
        while remaining:
            data = media.read(min(1024 * 1024, remaining))
            if not data:
                break
            remaining -= len(data)
            if media.size is None:
                self.wfile.write(f"{len(data):x}\r\n".encode("ascii"))
                self.wfile.write(data)
                self.wfile.write(b"\r\n")
            else:
                self.wfile.write(data)
        if media.size is None and (remaining or not media.read(1)):
            self.wfile.write(b"0\r\n\r\n")

    def import_source(self, size):
        # Only IDs cross this boundary. Providers construct their own URLs.
        try:
            request = json.loads(self.rfile.read(size))
        except (ValueError, RecursionError):
            return self.respond(400)
        if not isinstance(request, dict) or not isinstance(request.get("id"), str):
            return self.respond(400)
        key = request.get("resourceKey", "")
        if not isinstance(key, str):
            return self.respond(400)
        try:
            if self.path == "/youtube":
                cues = youtube_cues(request["id"])
                self.respond(200)
                return self.emit(cues=cues, slides=[])
            with open_drive(request["id"], key) as media:
                self.stream_media(media)
        except Exception as exc:
            if self.responded:
                # The media headers have already been sent. A truncated
                # response makes the browser discard the unfinished transfer.
                return
            self.respond(422)
            message = str(exc) if isinstance(exc, ValueError) else "Джерело не відповідає. Спробуйте пізніше."
            self.emit(message=message)

    def emit(self, **data):
        self.wfile.write((json.dumps(data, ensure_ascii=False) + "\n").encode("utf-8"))
        self.wfile.flush()

    def do_OPTIONS(self):
        if self.allow():
            self.respond(204)

    def do_GET(self):
        if self.path == "/player":
            return self.player()
        if self.allow():
            self.respond(200 if self.path == "/health" else 404)
            if self.path == "/health":
                self.emit(version=1)

    def player(self):
        # Iframe navigations include a Referer instead of an Origin header.
        referrer = self.headers.get("Referer", "").rstrip("/")
        if self.headers.get("Host") != f"{HOST}:{PORT}" or referrer not in ORIGINS:
            return self.send_error(403)
        contents = Path(__file__).with_name("player.html").read_bytes()
        self.send_response(200)
        self.send_header("Content-Type", "text/html; charset=utf-8")
        self.send_header("Content-Security-Policy", "frame-ancestors " + " ".join(sorted(ORIGINS)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(contents)

    def do_POST(self):
        if not self.allow():
            return
        size = self.headers.get("Content-Length", "")
        source = self.path in ("/drive", "/youtube")
        known = source or self.path in ("/audio", "/lecture")
        if not known or self.headers.get("X-Spilno") != "1":
            return self.respond(400)
        limit = 2048 if source else MAX_SIZE
        if not size.isdecimal() or len(size) > 10 or not 0 < int(size) <= limit:
            return self.respond(413)
        if not BUSY.acquire(blocking=False):
            return self.respond(409)
        try:
            if source:
                return self.import_source(int(size))
            with TemporaryDirectory(prefix="spilno-") as folder:
                path = Path(folder) / "recording"
                remaining = int(size)
                with path.open("wb") as out:
                    while remaining:
                        data = self.rfile.read(min(1024 * 1024, remaining))
                        if not data:
                            return
                        out.write(data)
                        remaining -= len(data)
                self.respond(200)
                try:
                    analyze(path, self.path == "/lecture", self.emit)
                except ValueError as exc:
                    self.emit(stage="error", message=str(exc))
                except ConnectionError:
                    return
                except Exception:
                    self.emit(stage="error", message="Збій розпізнавання. Перевірте локальні моделі.")
        except (ConnectionError, TimeoutError):
            return
        except OSError:
            self.close_connection = True
        finally:
            BUSY.release()


if __name__ == "__main__":
    ensure_models()
    with ThreadingHTTPServer((HOST, PORT), Handler) as server:
        print(f"Spilno transcription on {HOST}:{PORT}", flush=True)
        try:
            server.serve_forever()
        except KeyboardInterrupt:
            pass
