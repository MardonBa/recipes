"""Runs api/video.py locally on port 5328 (next.config.ts rewrites /api/video here in dev).

Loads .env.local so the fetcher sees the same secrets as Next.js.
"""

import os
import sys
from http.server import ThreadingHTTPServer

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))


def load_env(path: str):
    if not os.path.exists(path):
        return
    with open(path) as f:
        for line in f:
            line = line.strip()
            if not line or line.startswith("#") or "=" not in line:
                continue
            key, value = line.split("=", 1)
            os.environ.setdefault(key.strip(), value.strip().strip('"').strip("'"))


load_env(os.path.join(ROOT, ".env.local"))
sys.path.insert(0, os.path.join(ROOT, "api"))
from video import handler  # noqa: E402

port = int(os.environ.get("VIDEO_DEV_PORT", "5328"))
print(f"video fetcher on http://127.0.0.1:{port}/api/video", flush=True)
ThreadingHTTPServer(("127.0.0.1", port), handler).serve_forever()
