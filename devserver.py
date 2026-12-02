#!/usr/bin/env python3
"""Dev server: static files with caching disabled (so edits show on reload)."""
import http.server
import os
import sys

os.chdir(os.path.dirname(os.path.abspath(__file__)))  # always serve this folder

class NoCacheHandler(http.server.SimpleHTTPRequestHandler):
    def end_headers(self):
        self.send_header('Cache-Control', 'no-store')
        super().end_headers()

if __name__ == '__main__':
    port = int(sys.argv[1]) if len(sys.argv) > 1 else 8734
    http.server.ThreadingHTTPServer(('127.0.0.1', port), NoCacheHandler).serve_forever()
