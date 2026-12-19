import { env } from "@/lib/env";

export type VideoInfo = {
  title: string | null;
  caption: string | null;
  author: string | null;
  duration: number | null;
  webpage_url: string;
  file_uri: string | null;
  mime_type: string | null;
  /** Gemini file name, derived from the video's ID: files/recipes-<hash>. */
  file_name: string | null;
  /** True if Gemini already had this video and nothing was downloaded. */
  reused: boolean;
};

/** Calls the Python fetcher (api/video.py), which runs yt-dlp and uploads to Gemini. */
export async function fetchVideo(url: string, origin: string): Promise<VideoInfo> {
  const endpoint = env.videoFetcherUrl() || `${origin}/api/video`;
  const res = await fetch(endpoint, {
    method: "POST",
    headers: { "Content-Type": "application/json", "X-Video-Secret": env.videoSecret() },
    body: JSON.stringify({ url }),
    signal: AbortSignal.timeout(240_000),
  });
  const body = await res.json().catch(() => null);
  if (!res.ok || !body) {
    throw new Error(friendlyVideoError(body?.error ?? `video fetcher answered ${res.status}`));
  }
  return body as VideoInfo;
}

function friendlyVideoError(message: string): string {
  const m = message.toLowerCase();
  if (m.includes("login") || m.includes("cookies") || m.includes("rate-limit")) {
    return "That site wants a login before it shares the video. (Set YTDLP_COOKIES, see the README.)";
  }
  if (m.includes("private") || m.includes("unavailable") || m.includes("not available")) {
    return "That video is private or gone.";
  }
  if (m.includes("max_filesize") || m.includes("larger than")) return "That video is too long to read.";
  return `Couldn’t get the video: ${message}`;
}
