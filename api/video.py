"""Video fetcher for recipe imports (Vercel Python function at /api/video).

POST {"url": "..."} with the X-Video-Secret header. Downloads a TikTok or
Instagram video with yt-dlp, uploads it to the Gemini Files API and returns the
file URI plus the post's caption and metadata. Uploads are idempotent: the same
video always maps to the same Gemini file, and is only uploaded once (see
ensure_uploaded). For YouTube it only reads the
metadata: Gemini watches YouTube links directly, so nothing is downloaded.

Called only by the Next.js import route, server to server.
"""

from http.server import BaseHTTPRequestHandler
import hashlib
import hmac
import json
import os
import shutil
import tempfile
import time

MAX_BYTES = 200 * 1024 * 1024
# A single file with both audio and video: Vercel has no ffmpeg to merge streams.
FORMAT = "best[vcodec!=none][acodec!=none]/best/bestvideo"


def _is_youtube(url: str) -> bool:
    host = url.split("/")[2].lower() if "//" in url else ""
    return host.endswith("youtube.com") or host.endswith("youtu.be")


def _cookie_file(workdir: str):
    """Optional Netscape cookies (YTDLP_COOKIES) for posts that need a login."""
    cookies = os.environ.get("YTDLP_COOKIES")
    if not cookies:
        return None
    path = os.path.join(workdir, "cookies.txt")
    with open(path, "w") as f:
        f.write(cookies.replace("\\n", "\n"))
    return path


def _has_video(entry: dict) -> bool:
    if entry.get("vcodec") not in (None, "none") or entry.get("requested_formats"):
        return True
    return any(f.get("vcodec") not in (None, "none") for f in entry.get("formats") or [])


def _pick_entry(info: dict) -> dict:
    """Carousels come back as playlists: use the first video, else the first item."""
    entries = [e for e in (info.get("entries") or []) if e]
    if not entries:
        return info
    for e in entries:
        if e.get("vcodec") not in (None, "none") or e.get("requested_downloads"):
            return e
    return entries[0]


# ---- Idempotent uploads ---------------------------------------------------
# Each video gets a Gemini file name derived from the site and the video's own
# ID (not the link, so share links, short links and tracking params all map to
# the same file). Before downloading we look that name up:
#   ACTIVE and not about to expire  -> reuse it, no download, no upload
#   PROCESSING                      -> another request is uploading it: wait
#   FAILED or expiring soon         -> delete and upload again
#   missing                         -> download and upload under that name
# If two requests race, the loser's upload is refused as a duplicate name and
# it waits on the winner's file instead. Gemini deletes uploads after 48 hours.

FILE_PREFIX = "recipes-"
MIN_REMAINING = 30 * 60  # don't hand out a file with under 30 minutes to live
PROCESSING_TIMEOUT = 180


def file_name_for(entry: dict, url: str) -> str:
    """files/recipes-<31 hex>: lowercase alphanumerics and dashes, 39 characters (Gemini allows 40)."""
    site = (entry.get("extractor_key") or entry.get("extractor") or "").lower()
    video_id = entry.get("id")
    key = f"{site}:{video_id}" if site and video_id else (entry.get("webpage_url") or url)
    return "files/" + FILE_PREFIX + hashlib.sha256(key.encode()).hexdigest()[:31]


def _client():
    from google import genai

    return genai.Client(api_key=os.environ["GEMINI_API_KEY"])


def _state(f) -> str:
    return f.state.name if f is not None and f.state is not None else "STATE_UNSPECIFIED"


def _get(client, name: str):
    from google.genai import errors

    try:
        return client.files.get(name=name)
    except errors.ClientError as e:
        if e.code in (403, 404):  # missing (or already expired)
            return None
        raise


def _delete(client, name: str):
    from google.genai import errors

    try:
        client.files.delete(name=name)
    except errors.ClientError as e:
        if e.code not in (403, 404):
            raise


def _usable(f) -> bool:
    if _state(f) != "ACTIVE":
        return False
    expires = getattr(f, "expiration_time", None)
    return expires is None or expires.timestamp() - time.time() > MIN_REMAINING


def _wait_until_active(client, f):
    deadline = time.time() + PROCESSING_TIMEOUT
    while _state(f) == "PROCESSING":
        if time.time() > deadline:
            raise RuntimeError("Gemini took too long to process the video.")
        time.sleep(2)
        f = _get(client, f.name)
        if f is None:
            raise RuntimeError("The video upload disappeared while processing. Try again?")
    if _state(f) != "ACTIVE":
        raise RuntimeError("Gemini couldn't process the video.")
    return f


def _as_result(f) -> dict:
    return {"file_uri": f.uri, "mime_type": f.mime_type, "file_name": f.name}


def ensure_uploaded(client, name: str, download) -> dict:
    """Returns the Gemini file for `name`, downloading and uploading only if there isn't a usable one.

    `download` is called with no arguments and returns a local file path.
    """
    from google.genai import errors

    existing = _get(client, name)
    if existing is not None:
        if _state(existing) == "PROCESSING":
            existing = _wait_until_active(client, existing)
        if _usable(existing):
            return {**_as_result(existing), "reused": True}
        _delete(client, name)  # failed, or about to expire

    path = download()
    try:
        uploaded = client.files.upload(file=path, config={"name": name})
    except errors.ClientError:
        # Usually 409: another request uploaded this name first. Don't depend on
        # the exact code: if the file exists now, use it; otherwise it was a real error.
        uploaded = _get(client, name)
        if uploaded is None:
            raise
    return {**_as_result(_wait_until_active(client, uploaded)), "reused": False}


def fetch(url: str) -> dict:
    import yt_dlp

    youtube = _is_youtube(url)
    workdir = tempfile.mkdtemp(prefix="recipes-", dir="/tmp" if os.path.isdir("/tmp") else None)
    try:
        opts = {
            "outtmpl": os.path.join(workdir, "video.%(ext)s"),
            "format": FORMAT,
            # Gemini samples ~1 frame a second, so 720p H.264 reads as well as 4K HEVC and uploads faster.
            "format_sort": ["vcodec:h264", "res:720", "acodec"],
            "max_filesize": MAX_BYTES,
            "noplaylist": False,
            "playlist_items": "1-5",
            "quiet": True,
            "no_warnings": True,
            "noprogress": True,
            "cachedir": False,
            "socket_timeout": 20,
        }
        cookie_path = _cookie_file(workdir)
        if cookie_path:
            opts["cookiefile"] = cookie_path

        with yt_dlp.YoutubeDL(opts) as ydl:
            # Read the post first; the download only happens if Gemini doesn't have it yet.
            info = ydl.extract_info(url, download=False)
            entry = _pick_entry(info)

            result = {
                "title": entry.get("title") or info.get("title"),
                "caption": entry.get("description") or info.get("description"),
                "author": entry.get("uploader") or entry.get("channel") or info.get("uploader"),
                "duration": entry.get("duration") or info.get("duration"),
                "webpage_url": info.get("webpage_url") or url,
                "file_uri": None,
                "mime_type": None,
                "file_name": None,
                "reused": False,
            }
            # YouTube: Gemini watches the link itself. Image-only posts: caption only.
            if youtube or not _has_video(entry):
                return result

            def download() -> str:
                done = ydl.process_ie_result(dict(entry), download=True)
                for d in done.get("requested_downloads") or []:
                    if d.get("filepath") and os.path.exists(d["filepath"]):
                        return d["filepath"]
                raise RuntimeError("The video didn't download.")

            result.update(ensure_uploaded(_client(), file_name_for(entry, url), download))
            return result
    finally:
        shutil.rmtree(workdir, ignore_errors=True)


class handler(BaseHTTPRequestHandler):
    def _send(self, status: int, body: dict):
        data = json.dumps(body).encode()
        self.send_response(status)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(data)))
        self.end_headers()
        self.wfile.write(data)

    def do_POST(self):
        secret = os.environ.get("VIDEO_FETCH_SECRET", "")
        given = self.headers.get("X-Video-Secret", "")
        if not secret or not hmac.compare_digest(secret, given):
            return self._send(401, {"error": "unauthorized"})
        try:
            length = int(self.headers.get("Content-Length") or 0)
            url = json.loads(self.rfile.read(length) or b"{}").get("url")
            if not isinstance(url, str) or not url.startswith(("http://", "https://")):
                return self._send(400, {"error": "Send a url."})
            return self._send(200, fetch(url))
        except Exception as e:  # yt-dlp raises many kinds; report them all as one message
            message = str(e).replace("\x1b[0;31mERROR:\x1b[0m ", "").replace("ERROR: ", "")
            return self._send(502, {"error": message[:500]})

    def do_GET(self):
        self._send(405, {"error": "POST only"})
