import type { NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { isAllowedEmail } from "@/lib/env";
import { classifyUrl, youtubeWatchUrl } from "@/lib/import/classify";
import { fetchVideo } from "@/lib/import/video";
import { readWebPage } from "@/lib/import/web";
import { extractRecipe, type ExtractionInput } from "@/lib/import/gemini";
import { SOURCE_NAME } from "@/lib/types";

// Downloading and watching a video takes a while.
export const maxDuration = 300;

/**
 * Streams the import as newline-delimited JSON so the page can tick off the
 * receipt as it goes:
 *   {"type":"source", ...}         what we found
 *   {"type":"step","key":...}      a stage finished
 *   {"type":"draft", ...}          the extracted recipe
 *   {"type":"error","message":...} something went wrong (ends the stream)
 */
export async function POST(request: NextRequest) {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  if (!data?.claims || !isAllowedEmail(data.claims.email as string | undefined)) {
    return Response.json({ error: "Sign in first." }, { status: 401 });
  }

  const body = await request.json().catch(() => ({}));
  const rawUrl = typeof body.url === "string" ? body.url : "";
  const origin = request.nextUrl.origin;

  const stream = new ReadableStream({
    async start(controller) {
      const send = (event: object) => controller.enqueue(new TextEncoder().encode(JSON.stringify(event) + "\n"));
      try {
        const { url, type } = classifyUrl(rawUrl);
        const input: ExtractionInput = { sourceLabel: SOURCE_NAME[type] };
        let sourceUrl = url.toString();

        if (type === "web") {
          const page = await readWebPage(url);
          Object.assign(input, {
            title: page.title,
            author: page.author,
            pageJsonLd: page.recipeJsonLd,
            pageText: page.text,
          });
          send({ type: "source", sourceType: type, url: sourceUrl, title: page.title, author: page.author, caption: null, duration: null });
          send({ type: "step", key: "found" });
          send({ type: "step", key: "read_page", structured: page.recipeJsonLd.length > 0 });
        } else {
          const video = await fetchVideo(url.toString(), origin);
          sourceUrl = video.webpage_url || sourceUrl;
          Object.assign(input, {
            title: video.title,
            author: video.author,
            caption: video.caption,
            video: video.file_uri && video.mime_type ? { fileUri: video.file_uri, mimeType: video.mime_type } : null,
            youtubeUrl: type === "youtube" ? youtubeWatchUrl(url) : null,
          });
          send({
            type: "source",
            sourceType: type,
            url: sourceUrl,
            title: video.title,
            author: video.author,
            caption: video.caption?.slice(0, 280) ?? null,
            duration: video.duration,
          });
          send({ type: "step", key: "found" });
        }

        const draft = await extractRecipe(input);
        if (!draft.is_recipe) {
          send({ type: "error", message: draft.problem || "We couldn’t find a recipe in that one." });
        } else {
          send({ type: "draft", draft, sourceType: type, sourceUrl, author: input.author ?? null });
        }
      } catch (e) {
        send({ type: "error", message: e instanceof Error ? e.message : "Something went wrong." });
      } finally {
        controller.close();
      }
    },
  });

  return new Response(stream, {
    headers: { "Content-Type": "application/x-ndjson; charset=utf-8", "Cache-Control": "no-store" },
  });
}
