import json
import sys
import tempfile
import threading
import unittest
import urllib.error
import urllib.request
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
from serve import make_server  # noqa: E402


class ServeTest(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        root = Path(self.tmp.name)
        (root / "app").mkdir()
        (root / "videos").mkdir()
        (root / "app" / "index.html").write_text("<!DOCTYPE html>ok", encoding="utf-8")
        (root / "serve.py").write_text("secret", encoding="utf-8")
        self.root = root
        self.srv = make_server(root, 0)
        self.base = "http://127.0.0.1:%d" % self.srv.server_address[1]
        threading.Thread(target=self.srv.serve_forever, daemon=True).start()

    def tearDown(self):
        self.srv.shutdown()
        self.srv.server_close()
        self.tmp.cleanup()

    def vid(self, name, data=b"x"):
        (self.root / "videos" / name).write_bytes(data)

    def get(self, path, headers=None):
        req = urllib.request.Request(self.base + path, headers=headers or {})
        return urllib.request.urlopen(req)

    def status(self, path):
        try:
            return self.get(path).status
        except urllib.error.HTTPError as e:
            return e.code

    def test_list_filters_and_sorts(self):
        for n in ["10 B.mp4", "2 A.MP4", "notes.txt", "c.mov", "BACA SAYA.txt"]:
            self.vid(n)
        body = json.load(self.get("/api/videos"))
        self.assertEqual([f["file"] for f in body], ["2 A.MP4", "10 B.mp4", "c.mov"])

    def test_list_empty(self):
        self.assertEqual(json.load(self.get("/api/videos")), [])

    def test_url_encoding(self):
        name = "Keluarga (Pak Long) #1.mp4"
        self.vid(name, b"hello-video")
        url = json.load(self.get("/api/videos"))[0]["url"]
        self.assertEqual(self.get(url).read(), b"hello-video")

    def test_range(self):
        data = (bytes(range(256)) * 4)[:1000]
        self.assertEqual(len(data), 1000)
        self.vid("a.mp4", data)
        r = self.get("/videos/a.mp4", {"Range": "bytes=100-199"})
        self.assertEqual(r.status, 206)
        self.assertEqual(r.headers["Content-Range"], "bytes 100-199/1000")
        self.assertEqual(r.read(), data[100:200])

    def test_open_ended_range(self):
        self.vid("a.mp4", b"0123456789")
        r = self.get("/videos/a.mp4", {"Range": "bytes=7-"})
        self.assertEqual(r.status, 206)
        self.assertEqual(r.read(), b"789")

    def test_traversal_blocked(self):
        self.assertEqual(self.status("/videos/..%2Fserve.py"), 404)
        self.assertEqual(self.status("/../serve.py"), 404)
        self.assertEqual(self.status("/serve.py"), 404)

    def test_null_byte_is_404(self):
        self.assertEqual(self.status("/videos/a%00.mp4"), 404)
        self.assertEqual(self.status("/index%00.html"), 404)

    def test_app_index(self):
        self.assertIn(b"ok", self.get("/").read())


if __name__ == "__main__":
    unittest.main()
