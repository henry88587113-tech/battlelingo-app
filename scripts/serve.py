#!/usr/bin/env python3
"""SPA 정적 서버 — GitHub Pages 처럼 모르는 경로는 index.html 로 돌려준다."""
import http.server
import os
import socketserver
import sys

ROOT = sys.argv[2] if len(sys.argv) > 2 else os.path.join(os.path.dirname(__file__), "..", "dist-local")
PORT = int(sys.argv[1]) if len(sys.argv) > 1 else 8099
PREFIX = (sys.argv[3] if len(sys.argv) > 3 else "").rstrip("/")


class SPAHandler(http.server.SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=ROOT, **kwargs)

    def send_head(self):
        if PREFIX and self.path.startswith(PREFIX):
            self.path = self.path[len(PREFIX):] or "/"
        path = self.translate_path(self.path)
        if os.path.isdir(path):
            path = os.path.join(path, "index.html")
        if not os.path.exists(path):
            self.path = "/index.html"
        return super().send_head()

    def log_message(self, *args):
        pass


class ReusableServer(socketserver.TCPServer):
    allow_reuse_address = True


with ReusableServer(("127.0.0.1", PORT), SPAHandler) as httpd:
    httpd.serve_forever()
