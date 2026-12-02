"""Serve an archived OH-AI checkout on the authenticated preview port."""
import argparse
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import unquote, urlsplit


class PreviewHandler(SimpleHTTPRequestHandler):
    extensions_map = {
        **SimpleHTTPRequestHandler.extensions_map,
        ".css": "text/css; charset=utf-8",
        ".mjs": "text/javascript; charset=utf-8",
        ".js": "text/javascript; charset=utf-8",
        ".html": "text/html; charset=utf-8",
        ".json": "application/json; charset=utf-8",
        ".png": "image/png",
    }

    def end_headers(self):
        self.send_header("X-Content-Type-Options", "nosniff")
        # The Service Worker controls offline caching and checks integrity independently.
        self.send_header("Cache-Control", "no-cache")
        super().end_headers()

    def send_head(self):
        url = urlsplit(self.path)
        if url.path in ("/", "/index.html", "/oh-ai"):
            self.send_response(307)
            self.send_header("Location", "/oh-ai/" + ("?" + url.query if url.query else ""))
            self.send_header("Content-Length", "0")
            self.end_headers()
            return None
        if not url.path.startswith("/oh-ai/") or ".." in unquote(url.path).split("/"):
            self.send_error(404)
            return None
        return super().send_head()

    def list_directory(self, path):
        self.send_error(404)
        return None


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--directory", required=True, type=Path)
    parser.add_argument("--port", default=3000, type=int)
    parser.add_argument("--bind", default="127.0.0.1")
    args = parser.parse_args()
    if not (args.directory / "oh-ai/index.html").is_file():
        parser.error("--directory must contain an archived oh-ai/index.html")
    handler = partial(PreviewHandler, directory=args.directory.resolve())
    with ThreadingHTTPServer((args.bind, args.port), handler) as server:
        server.serve_forever()


if __name__ == "__main__":
    main()
