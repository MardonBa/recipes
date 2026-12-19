import type { SourceType } from "@/lib/types";

export type ClassifiedUrl = { url: URL; type: Exclude<SourceType, "mine"> };

/** Parses a pasted link and says which kind of source it is. Throws on junk. */
export function classifyUrl(raw: string): ClassifiedUrl {
  let url: URL;
  try {
    url = new URL(raw.trim().match(/^https?:\/\//i) ? raw.trim() : `https://${raw.trim()}`);
  } catch {
    throw new Error("That doesn’t look like a link.");
  }
  if (url.protocol !== "https:" && url.protocol !== "http:") {
    throw new Error("Only http and https links work.");
  }
  const host = url.hostname.toLowerCase().replace(/^(www|m|vm|vt)\./, "");
  if (host === "tiktok.com" || host.endsWith(".tiktok.com")) return { url, type: "tiktok" };
  if (host === "instagram.com" || host === "instagr.am") return { url, type: "instagram" };
  if (host === "youtube.com" || host === "youtu.be" || host === "music.youtube.com") {
    return { url, type: "youtube" };
  }
  return { url, type: "web" };
}

/** Gemini reads public YouTube videos straight from a watch URL. Shorts links need rewriting. */
export function youtubeWatchUrl(url: URL): string {
  const host = url.hostname.replace(/^www\./, "");
  let id: string | null = null;
  if (host === "youtu.be") id = url.pathname.slice(1).split("/")[0];
  else if (url.pathname.startsWith("/shorts/")) id = url.pathname.split("/")[2];
  else id = url.searchParams.get("v");
  return id ? `https://www.youtube.com/watch?v=${id}` : url.toString();
}
