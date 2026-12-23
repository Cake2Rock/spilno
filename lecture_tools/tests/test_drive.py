from email.message import Message
from io import BytesIO
from unittest import TestCase
from unittest.mock import patch
from urllib.request import Request

from lecture_tools.drive import DriveRedirect, open_drive


def response(kind="video/mp4", length="5"):
    source = BytesIO(b"media")
    source.status = 200
    source.headers = Message()
    source.headers["Content-Type"] = kind
    if length is not None:
        source.headers["Content-Length"] = length
    return source


class DriveTests(TestCase):
    @patch("lecture_tools.drive.build_opener")
    def test_download_streams_a_single_shared_file(self, builder):
        opener = builder.return_value
        source = opener.open.return_value = response()
        with open_drive("public_FiLe-123", "0-share_key") as media:
            self.assertEqual((media.content_type, media.size), ("video/mp4", 5))
            self.assertEqual(media.read(2), b"me")
            self.assertEqual(media.read(3), b"dia")
        self.assertTrue(source.closed)
        self.assertEqual(opener.open.call_args.args[0],
                         "https://drive.usercontent.google.com/download?"
                         "id=public_FiLe-123&export=download&resourcekey=0-share_key")
        opener.open.return_value = response("audio/x-wav", None)
        with open_drive("public_FiLe-123") as media:
            self.assertEqual((media.content_type, media.size), ("audio/wav", None))

    @patch("lecture_tools.drive.build_opener")
    def test_rejects_indirect_urls_login_and_non_media(self, builder):
        for bad_id, key in (("https://example.org", ""), ("public_FiLe-123", "&id=other"),
                            (10, ""), ("public_FiLe-123", None)):
            with self.assertRaises(ValueError), open_drive(bad_id, key):
                self.fail("invalid link accepted")
        builder.assert_not_called()
        handler = DriveRedirect()
        req = Request("https://drive.usercontent.google.com/download?id=public_FiLe-123")
        for url in ("https://drive.google.com.example.org/uc", "https://accounts.google.com/",
                    "https://drive.google.com@localhost/uc", "http://drive.google.com/uc"):
            self.assertIsNone(handler.redirect_request(req, None, 302, "", {}, url))
        for kind in ("text/html", "application/zip", "application/octet-stream"):
            source = builder.return_value.open.return_value = response(kind)
            with self.assertRaises(ValueError), open_drive("public_FiLe-123"):
                self.fail("non-media accepted")
            self.assertTrue(source.closed)
