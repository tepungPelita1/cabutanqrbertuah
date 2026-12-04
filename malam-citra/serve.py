"""Local server for the Anugerah Malam Citra backdrop.

Serves app/ as the site, videos/ with HTTP Range (so videos can seek), and
GET /api/videos with the sorted list of playable files. Binds 127.0.0.1 only;
nothing leaves this laptop.
"""
import json
import mimetypes
import re
import sys
import webbrowser
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import quote, unquote, urlsplit

PORT = 5577
VIDEO_EXT = {".mp4", ".webm", ".mov", ".m4v"}
mimetypes.add_type("video/mp4", ".mp4")
mimetypes.add_type("video/mp4", ".m4v")
mimetypes.add_type("video/webm", ".webm")
mimetypes.add_type("video/quicktime", ".mov")
mimetypes.add_type("text/javascript", ".js")
mimetypes.add_type("font/woff2", ".woff2")


def natural_key(name):
    return [int(t) if t.isdigit() else t.lower() for t in re.split(r"(\d+)", name)]


def list_videos(folder):
    if not folder.is_dir():
        return []
    files = [p.name for p in folder.iterdir() if p.is_file() and p.suffix.lower() in VIDEO_EXT]
    return [{"file": n, "url": "/videos/" + quote(n)} for n in sorted(files, key=natural_key)]


def inside(base, target):
    try:
        target.relative_to(base)
        return True
    except ValueError:
        return False


def make_server(root, port):
    root = Path(root).resolve()
    app_dir, vid_dir = root / "app", root / "videos"

    class Handler(SimpleHTTPRequestHandler):
        def log_message(self, fmt, *args):
            pass

        def resolve(self):
            path = unquote(urlsplit(self.path).path)
            if path.startswith("/videos/"):
                base, rel = vid_dir, path[len("/videos/"):]
            else:
                base, rel = app_dir, path.lstrip("/") or "index.html"
            try:
                target = (base / rel).resolve()
                if not inside(base.resolve(), target):
                    return None
                if target.is_dir():
                    target = target / "index.html"
                return target if target.is_file() else None
            except (ValueError, OSError):  # e.g. %00 in the path
                return None

        def do_HEAD(self):
            self.do_GET(head=True)

        def do_GET(self, head=False):
            if urlsplit(self.path).path == "/api/videos":
                body = json.dumps(list_videos(vid_dir)).encode("utf-8")
                self.send_response(200)
                self.send_header("Content-Type", "application/json; charset=utf-8")
                self.send_header("Content-Length", str(len(body)))
                self.send_header("Cache-Control", "no-store")
                self.end_headers()
                if not head:
                    self.wfile.write(body)
                return
            target = self.resolve()
            if target is None:
                self.send_error(404)
                return
            size = target.stat().st_size
            start, end = 0, size - 1
            m = re.fullmatch(r"bytes=(\d*)-(\d*)", self.headers.get("Range", "").strip())
            partial = bool(m) and (m.group(1) or m.group(2))
            if partial:
                if m.group(1):
                    start = int(m.group(1))
                    end = min(int(m.group(2)), size - 1) if m.group(2) else size - 1
                else:
                    start = max(0, size - int(m.group(2)))
                if start > end or start >= size:
                    self.send_response(416)
                    self.send_header("Content-Range", "bytes */%d" % size)
                    self.end_headers()
                    return
            length = end - start + 1
            self.send_response(206 if partial else 200)
            self.send_header("Content-Type", mimetypes.guess_type(target.name)[0] or "application/octet-stream")
            self.send_header("Accept-Ranges", "bytes")
            self.send_header("Content-Length", str(length))
            if partial:
                self.send_header("Content-Range", "bytes %d-%d/%d" % (start, end, size))
            self.end_headers()
            if head:
                return
            try:
                with open(target, "rb") as f:
                    f.seek(start)
                    left = length
                    while left > 0:
                        chunk = f.read(min(1 << 20, left))
                        if not chunk:
                            break
                        self.wfile.write(chunk)
                        left -= len(chunk)
            except (ConnectionResetError, ConnectionAbortedError, BrokenPipeError):
                pass

    return ThreadingHTTPServer(("127.0.0.1", port), Handler)


if __name__ == "__main__":
    srv = make_server(Path(__file__).parent, PORT)
    url = "http://127.0.0.1:%d" % PORT
    print("Backdrop Malam Citra jalan di", url, "- tutup tetingkap ini untuk berhenti.")
    if "--open" in sys.argv:
        webbrowser.open(url)
    try:
        srv.serve_forever()
    except KeyboardInterrupt:
        pass
