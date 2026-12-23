from http.client import HTTPConnection
from http.server import ThreadingHTTPServer
from pathlib import Path
from threading import Thread
from unittest import TestCase
from unittest.mock import patch

from lecture_tools.server import BUSY, Handler, HOST, PORT


class LocalOnlyTests(TestCase):
    def setUp(self):
        self.httpd = ThreadingHTTPServer((HOST, 0), Handler)
        Thread(target=self.httpd.serve_forever, daemon=True).start()
        self.addCleanup(self.httpd.server_close)
        self.addCleanup(self.httpd.shutdown)

    def post(self, origin="http://127.0.0.1:8897", host=f"{HOST}:{PORT}", token="1",
             path="/lecture", body=b"test"):
        conn = HTTPConnection(*self.httpd.server_address, timeout=3)
        try:
            conn.request("POST", path, body, {
                "Origin": origin, "Host": host, "X-Spilno": token,
            })
            response = conn.getresponse()
            return response.status, response.read()
        finally:
            conn.close()

    def test_origin_host_and_header_required(self):
        self.assertEqual(self.post(origin="https://example.com")[0], 403)
        self.assertEqual(self.post(host="example.com")[0], 403)
        self.assertEqual(self.post(token="")[0], 400)
        with BUSY:
            self.assertEqual(self.post()[0], 409)

    def test_sources_require_local_origin_and_return_only_the_requested_content(self):
        from io import BytesIO
        body = b'{"id":"AbCdEfg_123"}'
        self.assertEqual(self.post(path="/youtube", body=body, token="")[0], 400)
        self.assertEqual(self.post(path="/drive", body=body, origin="https://example.org")[0], 403)
        self.assertEqual(self.post(path="/youtube", body=b'{"id":null}')[0], 400)
        with patch("lecture_tools.server.youtube_cues", return_value=[{"text": "one"}]):
            code, result = self.post(path="/youtube", body=body)
            self.assertEqual(code, 200)
            self.assertIn(b'"one"', result)
        with patch("lecture_tools.server.open_drive") as drive:
            stream = BytesIO(b"video")
            stream.content_type = "video/mp4"
            stream.size = None
            drive.return_value.__enter__.return_value = stream
            self.assertEqual(self.post(path="/drive", body=body), (200, b"video"))
            stream.size = 5 * 1024 ** 3
            self.assertEqual(self.post(path="/drive", body=body)[0], 413)
        self.assertFalse(BUSY.locked())

    def test_temporary_recording_is_removed_even_on_failure(self):
        paths = []

        def fail(path: Path, scan, emit):
            paths.append(path)
            self.assertEqual(path.read_bytes(), b"test")
            raise ValueError("no audio")

        with patch("lecture_tools.server.analyze", side_effect=fail):
            code, result = self.post()
        self.assertEqual(code, 200)
        self.assertIn(b"no audio", result)
        self.assertFalse(paths[0].exists())
        self.assertFalse(BUSY.locked())
