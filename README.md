# Recipes

A recipe box for two. Paste a TikTok, an Instagram reel, a YouTube video or a recipe blog, and Gemini writes the recipe down: it reads the caption, listens to the audio and reads what's on screen. You give the draft a once-over, then save it.

v1 has three screens, from the wireframe canvas: **Library** (folders, filters, search), **Import and review**, and **Recipe** (tick-off ingredients, step timers, "i made this!"). Cook mode, the kitchen diary, photos and unit conversion are not in v1.

## How it fits together

```mermaid
flowchart LR
  B[Browser] -->|POST /import/run| N[Next.js route]
  N -->|blog link| W[fetch page + JSON-LD]
  N -->|TikTok / Instagram / YouTube| P[api/video.py<br/>yt-dlp]
  P -->|upload video| F[Gemini Files API]
  N -->|video or YouTube URL + caption / page text| G[Gemini]
  G -->|structured JSON draft| N
  N -->|streamed progress + draft| B
  B -->|save| S[(Supabase Postgres<br/>row-level security)]
```

- **Next.js 16** app on Vercel (`src/`). Auth and data use **Supabase**: Google sign-in, plus Postgres with row-level security, so each person sees only their own recipes and folders.
- **`api/video.py`** is a Vercel Python function. It runs yt-dlp to fetch TikTok and Instagram videos, uploads them to Gemini, and returns the file reference with the caption. For YouTube it only reads the description: Gemini watches YouTube links directly.
- **`src/lib/import/gemini.ts`** holds the extraction prompt and JSON schema. Uncertain amounts come back flagged with a note, and the review screen highlights them.
- Only emails in `ALLOWED_EMAILS` get past sign-in. The proxy (`src/proxy.ts`) and the auth callback both enforce this.

## Setup

### 1. Supabase

1. Create a project at [supabase.com](https://supabase.com).
2. In **SQL Editor**, run [`supabase/migrations/0001_init.sql`](supabase/migrations/0001_init.sql).
3. **Authentication → Sign In / Providers → Google**: turn it on. It needs a Google OAuth client:
   - In [Google Cloud Console](https://console.cloud.google.com/apis/credentials), go to **Create credentials → OAuth client ID → Web application**.
   - Authorized redirect URI: the callback URL shown on Supabase's Google provider page (`https://<project>.supabase.co/auth/v1/callback`).
   - Paste the client ID and secret into Supabase.
4. **Authentication → URL Configuration**:
   - Site URL: your production URL (e.g. `https://recipes.vercel.app`).
   - Redirect URLs: add `http://localhost:3000/auth/callback` and `https://<your-domain>/auth/callback`.
5. **Project Settings → API**: copy the project URL and the publishable (or anon) key.

### 2. Gemini

Get an API key at [Google AI Studio](https://aistudio.google.com/apikey). The model is `gemini-helium`; `GEMINI_MODEL` overrides it.

### 3. Environment

```bash
cp .env.example .env.local
```

Fill it in, and generate the fetcher secret with:

```bash
openssl rand -hex 32
```

### 4. Run locally

You need Node 20+ and [uv](https://docs.astral.sh/uv/), which runs the Python video fetcher with its own Python 3.12.

```bash
npm install
```

```bash
npm run dev
```

This starts Next.js on http://localhost:3000, and the video fetcher on port 5328. Next forwards `/api/video` to the fetcher in development.

### 5. Deploy to Vercel

1. Push the repo and import it in Vercel. It picks up Next.js, plus `api/video.py` as a Python function (dependencies come from `requirements.txt`, settings from `vercel.json`).
2. Add every variable from `.env.example` under **Settings → Environment Variables**.
3. Add the production `/auth/callback` URL to Supabase's redirect URLs (step 1.4).

Vercel's Deployment Protection blocks server-to-server calls on **preview** deployments. Imports work on production. To test imports on a preview, turn protection off for previews, or set `VIDEO_FETCHER_URL` to the production `/api/video`.

## Gemini costs and caching

Helium only does **implicit** prompt caching: no cache to create or pay storage for. Gemini reuses a recent identical prefix of at least 4,096 tokens and charges 5% for it. Caching is best effort, and the last ~2,050 tokens of every request are always billed in full. [`gemini.ts`](src/lib/import/gemini.ts) is set up for it:

- **Static first, variable last.** The system instruction, output schema and settings never change between requests, and contain no dates or ids. The video comes next, and the caption or page text comes last.
- **Hits will be rare, and that's fine.** The static prompt is about 1,000 tokens, under the 4,096 minimum, so it isn't cached by itself, and every import is a different video. Padding the prompt to 4,096 would cost more than it saves at this volume. Only a repeat of the same video can hit the cache: the same YouTube link, or a TikTok or reel imported again while its upload is still in Gemini (see below). An import costs about 2 cents either way.
- **Settings stay fixed**, because changing them invalidates the cache: low media resolution (~100 tokens/s instead of ~300) and `AUTO` video processing. Thinking level is `LOW` by default, since thinking tokens bill at the output rate. It's configurable with `GEMINI_THINKING_LEVEL`.
- **Check it's working:** every import logs a `gemini_usage` line (prompt, cached, thinking and output tokens) to Vercel's runtime logs.

From January 12, 2027, Google bills cache *writes* on Gemini 4 at 1.25× the input rate. That makes one-off video imports slightly dearer, with nothing to opt out of from the Developer API yet. Revisit if the logs show few cache hits.

## Idempotent video uploads

The same video is uploaded to Gemini at most once. [`api/video.py`](api/video.py) names each upload after the video itself, `files/recipes-<hash of site + video ID>`, so share links, short links and tracking parameters all map to the same file. Before downloading anything it looks that name up:

| Gemini has… | What happens |
|---|---|
| nothing under that name | download, then upload under that name |
| an active file with 30+ minutes left | reuse it: no download, no upload |
| a file still processing (another import is uploading it) | wait for it |
| a failed file, or one about to expire | delete it and upload again |

If two imports race, Gemini refuses the second upload because the name is taken, and that import waits on the first one's file. Uploads aren't deleted after extraction; Gemini removes them after 48 hours. Both users' imports share these uploads: they're copies of public videos and never shown to anyone.

## Known limits

- **Instagram** often refuses to share reels without a login. If imports fail with a login message, export cookies from a logged-in throwaway account (Netscape format, e.g. with a "cookies.txt" browser extension) and set them as `YTDLP_COOKIES`. TikTok and YouTube worked without cookies in testing.
- **Video length**: downloads are capped at 200 MB, and the whole import must finish within Vercel's 300-second function limit. Short-form recipe videos take well under a minute.
- **YouTube** works for public videos only.
- yt-dlp breaks now and then when sites change. If imports start failing, bump the version in `requirements.txt`.

## Scripts

| | |
|---|---|
| `npm run dev` | Next.js and the video fetcher together |
| `npm run dev:next` | Next.js only (blog imports still work; video imports don't) |
| `npm run typecheck` | Generate route types and run `tsc` |
| `npm run lint` | ESLint |
| `npm run build` | Production build |
