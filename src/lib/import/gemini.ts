import {
  GoogleGenAI,
  MediaProcessing,
  PartMediaResolutionLevel,
  ThinkingLevel,
  type GenerateContentConfig,
  type Part,
} from "@google/genai";
import { env } from "@/lib/env";
import type { DraftIngredient, Step } from "@/lib/types";

export type Extraction = {
  is_recipe: boolean;
  problem: string | null;
  title: string;
  servings: string;
  prep: string;
  cook: string;
  ingredients: DraftIngredient[];
  steps: Step[];
  used_caption: boolean;
  used_audio: boolean;
  used_on_screen_text: boolean;
};

const schema = {
  type: "object",
  properties: {
    is_recipe: { type: "boolean", description: "False if there is no recipe here at all." },
    problem: {
      type: ["string", "null"],
      description: "If is_recipe is false, one short casual lowercase sentence saying why. Else null.",
    },
    title: { type: "string", description: "Short dish name in lowercase, e.g. 'crispy gochujang chicken thighs'." },
    servings: { type: "string", description: "Number of servings, e.g. '4'. Empty string if unknown." },
    prep: { type: "string", description: "Prep time like '10 min' or '1 h 15 min'. Empty string if unknown." },
    cook: { type: "string", description: "Cook time like '30 min'. Empty string if unknown." },
    ingredients: {
      type: "array",
      items: {
        type: "object",
        properties: {
          group: {
            type: ["string", "null"],
            description: "Component this belongs to, lowercase with 'the', e.g. 'the sauce'. Null when the recipe has no components.",
          },
          qty: { type: "string", description: "Amount and unit exactly as given, e.g. '2 tbsp', '3 cloves', 'to taste'." },
          item: { type: "string", description: "The ingredient with any prep note, e.g. 'garlic, minced'." },
          source: {
            type: "string",
            enum: ["caption", "heard it", "on screen", "page", "guess"],
            description: "Where you found it.",
          },
          flagged: { type: "boolean", description: "True if the amount or the ingredient itself is uncertain." },
          note: {
            type: "string",
            description: "If flagged: a short casual lowercase note for the cook, e.g. 'she said “a splash”. we guessed 1 tbsp'. Else empty.",
          },
        },
        required: ["group", "qty", "item", "source", "flagged", "note"],
      },
    },
    steps: {
      type: "array",
      items: {
        type: "object",
        properties: {
          text: { type: "string", description: "One clear instruction in the imperative, full sentences." },
          timer_minutes: {
            type: ["number", "null"],
            description: "Minutes, only if this step has an explicit duration to wait for. Else null.",
          },
        },
        required: ["text", "timer_minutes"],
      },
    },
    used_caption: { type: "boolean", description: "True if the caption or description gave recipe information." },
    used_audio: { type: "boolean", description: "True if spoken audio in the video gave recipe information." },
    used_on_screen_text: { type: "boolean", description: "True if text shown on screen gave recipe information." },
  },
  required: [
    "is_recipe", "problem", "title", "servings", "prep", "cook", "ingredients", "steps",
    "used_caption", "used_audio", "used_on_screen_text",
  ],
};

const INSTRUCTIONS = `You turn cooking videos and recipe pages into a written recipe someone can cook from.

Combine everything you are given: the caption or description, what is said aloud in the video, and text or ingredients shown on screen. Watch the whole video. Prefer exact amounts that are stated or shown. When an amount is only implied (a "splash", "some", eyeballed on screen), estimate a sensible amount, set flagged to true and explain in the note. Also flag anything shown only as a garnish or that you are unsure belongs in the recipe.

Keep ingredient amounts in the units the source used. Do not convert units. Do not invent ingredients or steps that are not supported by the source; if a step is obvious but unstated, you may include it, flagged on the ingredient side only if it adds an ingredient.

Write steps as clear, complete instructions in the order they happen. Include temperatures and doneness cues. Give timer_minutes only for steps with an explicit wait (bake 20 minutes, simmer 2 minutes).

If the material is not a recipe, set is_recipe to false and explain in problem.`;

export type ExtractionInput = {
  sourceLabel: string;
  title?: string | null;
  author?: string | null;
  caption?: string | null;
  /** Gemini Files API upload, for downloaded TikTok and Instagram videos. */
  video?: { fileUri: string; mimeType: string } | null;
  /** A public YouTube watch URL, which Gemini reads directly. */
  youtubeUrl?: string | null;
  pageJsonLd?: unknown[];
  pageText?: string | null;
};

// ---- Prompt caching -------------------------------------------------------
// Gemini Helium (Gemini 4) only does implicit caching: it reuses the longest
// prefix it has seen recently (best effort, minimum 4,096 tokens, 95% off) and
// always bills the last ~2,050 tokens at the full rate. So:
//   1. Everything static comes first and never changes between requests:
//      the config below, the system instruction and the schema. No dates, ids
//      or per-request text in any of them. Changing the thinking level or media
//      settings invalidates the cache, so they are fixed per deployment.
//   2. The video comes next, then the variable text (caption, page) last.
//      Gemini's video docs also ask for text after the video.
// The static prefix (~1k tokens) is under Helium's 4,096 minimum, so in
// practice only a repeat of the same video (e.g. the same YouTube link twice)
// can hit the cache. Hits are rare at this volume; the ordering costs nothing.
const MODEL_CONFIG: GenerateContentConfig = {
  systemInstruction: INSTRUCTIONS,
  responseMimeType: "application/json",
  responseJsonSchema: schema,
  // Reading a recipe off a video needs little deliberation, and thinking
  // tokens bill at the output rate.
  thinkingConfig: { thinkingLevel: thinkingLevel() },
};

function thinkingLevel(): ThinkingLevel {
  const wanted = (process.env.GEMINI_THINKING_LEVEL ?? "LOW").toUpperCase();
  return (Object.values(ThinkingLevel) as string[]).includes(wanted) ? (wanted as ThinkingLevel) : ThinkingLevel.LOW;
}

/** Same settings on every video part, so the cached prefix stays reusable. */
function videoPart(fileUri: string, mimeType?: string): Part {
  return {
    fileData: mimeType ? { fileUri, mimeType } : { fileUri },
    // Short clips are read frame by frame, long ones navigated. Set explicitly
    // because older SDK paths fall back to STATIC.
    mediaProcessing: MediaProcessing.AUTO,
    // ~100 tokens per second instead of ~300: plenty to read on-screen text.
    mediaResolution: { level: PartMediaResolutionLevel.MEDIA_RESOLUTION_LOW },
  };
}

export async function extractRecipe(input: ExtractionInput): Promise<Extraction> {
  const ai = new GoogleGenAI({ apiKey: env.geminiKey() });

  const parts: Part[] = [];
  if (input.video) parts.push(videoPart(input.video.fileUri, input.video.mimeType));
  if (input.youtubeUrl) parts.push(videoPart(input.youtubeUrl));

  const context = [
    `Source: ${input.sourceLabel}`,
    input.title && `Post title: ${input.title}`,
    input.author && `Creator: ${input.author}`,
    input.caption && `Caption / description:\n${input.caption}`,
    input.pageJsonLd?.length && `Structured recipe data from the page (JSON-LD):\n${JSON.stringify(input.pageJsonLd).slice(0, 40_000)}`,
    input.pageText && `Page text:\n${input.pageText}`,
    !input.video && !input.youtubeUrl && !input.caption && !input.pageText && "(No content could be read.)",
  ]
    .filter(Boolean)
    .join("\n\n");
  parts.push({ text: context });

  const res = await ai.models.generateContent({
    model: env.geminiModel(),
    contents: [{ role: "user", parts }],
    config: MODEL_CONFIG,
  });

  const usage = res.usageMetadata;
  // Shows up in Vercel's runtime logs: how much of each request came from cache.
  console.info(
    JSON.stringify({
      event: "gemini_usage",
      model: env.geminiModel(),
      source: input.sourceLabel,
      prompt_tokens: usage?.promptTokenCount ?? null,
      cached_tokens: usage?.cachedContentTokenCount ?? 0,
      thinking_tokens: usage?.thoughtsTokenCount ?? 0,
      output_tokens: usage?.candidatesTokenCount ?? null,
    }),
  );

  const text = res.text;
  if (!text) throw new Error("Gemini sent back nothing. Try again?");
  const out = JSON.parse(text) as Extraction;
  out.ingredients = (out.ingredients ?? []).map((i) => ({
    ...i,
    group: i.group?.trim() || null,
    note: i.flagged ? i.note : "",
  }));
  out.steps = (out.steps ?? []).map((s) => ({
    text: s.text,
    timer_minutes: typeof s.timer_minutes === "number" && s.timer_minutes > 0 ? s.timer_minutes : null,
  }));

  // The upload is not deleted: it is named after the video, so importing the
  // same video again within 48 hours reuses it (see api/video.py). Gemini
  // deletes uploads after 48 hours.
  return out;
}
