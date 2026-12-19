"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { RecipeForm } from "@/components/RecipeForm";
import type { Extraction } from "@/lib/import/gemini";
import { SOURCE_NAME, type Folder, type SourceType } from "@/lib/types";

type Source = {
  sourceType: Exclude<SourceType, "mine">;
  url: string;
  title: string | null;
  author: string | null;
  caption: string | null;
  duration: number | null;
};

type DraftEvent = { draft: Extraction; sourceType: SourceType; sourceUrl: string; author: string | null };

type State =
  | { phase: "running"; source: Source | null; found: boolean; structured: boolean | null }
  | { phase: "error"; source: Source | null; message: string }
  | { phase: "done"; source: Source | null; structured: boolean | null; result: DraftEvent };

export function ImportView({ folders }: { folders: Folder[] }) {
  const url = useSearchParams().get("url");
  if (!url) return <PasteLink />;
  return <Importer key={url} url={url} folders={folders} />;
}

function PasteLink() {
  const router = useRouter();
  const [link, setLink] = useState("");
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (link.trim()) router.push(`/import?url=${encodeURIComponent(link.trim())}`);
  };
  return (
    <main className="page">
      <section className="sheet import-card torn-bottom">
        <h1>paste a recipe link</h1>
        <p>A TikTok, a reel, a YouTube video or a recipe blog.</p>
        <form className="import-form" onSubmit={submit}>
          <label>
            <span className="sr-only">Recipe link</span>
            <input className="underline-input" type="url" required autoFocus placeholder="paste the link here" value={link} onChange={(e) => setLink(e.target.value)} />
          </label>
          <button type="submit" className="stamp-button">GET IT →</button>
        </form>
      </section>
    </main>
  );
}

function Importer({ url, folders }: { url: string; folders: Folder[] }) {
  const [state, setState] = useState<State>({ phase: "running", source: null, found: false, structured: null });
  const started = useRef(false);
  const [orderNo] = useState(() => String(Math.floor(Math.random() * 9000) + 1000).padStart(4, "0"));

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    run(url, setState);
  }, [url]);

  const source = state.source;
  const isWeb = source?.sourceType === "web" || (!source && !/tiktok|instagram|youtu/i.test(url));

  return (
    <main className="page import-layout">
      <aside aria-label="Source" className="import-aside">
        <SourceCard url={url} source={source} />
        <Receipt state={state} isWeb={isWeb} orderNo={orderNo} />
      </aside>

      <section aria-label="Review recipe" className="sheet review-sheet">
        <span aria-hidden="true" className="margin-line" />
        <span aria-hidden="true" className="tape" style={{ top: -13, right: 60, width: 130, height: 26, background: "var(--tape-mint)", transform: "rotate(4deg)" }} />
        {state.phase === "running" && (
          <div className="waiting" role="status">
            <span className="form-kicker">hang on…</span>
            <h1>{isWeb ? "reading the page" : "watching the video for you"}</h1>
            <p>{isWeb ? "This takes a few seconds." : "Videos take up to a minute: we listen to it and read everything on screen."}</p>
          </div>
        )}
        {state.phase === "error" && (
          <div className="waiting" role="alert">
            <span className="form-kicker">hmm.</span>
            <h1>that one didn’t work</h1>
            <p className="error-note">{state.message}</p>
            <p>You can try again, paste a different link, or <Link href="/recipes/new">write it down yourself</Link>.</p>
            <div style={{ display: "flex", gap: 20, alignItems: "center" }}>
              <button type="button" className="stamp-button" onClick={() => { setState({ phase: "running", source: null, found: false, structured: null }); run(url, setState); }}>TRY AGAIN</button>
              <Link href="/import" className="hand" style={{ fontSize: 22 }}>different link</Link>
            </div>
          </div>
        )}
        {state.phase === "done" && (
          <RecipeForm
            folders={folders}
            kicker="got it! give it a once-over ↓"
            cancelHref="/"
            cancelLabel="toss it"
            initial={{
              title: state.result.draft.title,
              folder_id: null,
              source_type: state.result.sourceType,
              source_url: state.result.sourceUrl,
              source_author: state.result.author,
              servings: state.result.draft.servings,
              prep: state.result.draft.prep,
              cook: state.result.draft.cook,
              ingredients: state.result.draft.ingredients,
              steps: state.result.draft.steps,
            }}
          />
        )}
      </section>
    </main>
  );
}

async function run(url: string, setState: (fn: (s: State) => State) => void) {
  const fail = (message: string) => setState((s) => ({ phase: "error", source: s.source, message }));
  let res: Response;
  try {
    res = await fetch("/import/run", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ url }),
    });
  } catch {
    return fail("Couldn’t reach the kitchen. Check your connection?");
  }
  if (res.status === 401 || res.redirected) return fail("You’ve been signed out. Sign in again and retry.");
  if (!res.ok || !res.body) return fail(`Something went wrong (${res.status}).`);

  const reader = res.body.pipeThrough(new TextDecoderStream()).getReader();
  let buffer = "";
  let finished = false;
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    buffer += value;
    const lines = buffer.split("\n");
    buffer = lines.pop() ?? "";
    for (const line of lines) {
      if (!line.trim()) continue;
      const event = JSON.parse(line);
      if (event.type === "source") {
        const source: Source = { sourceType: event.sourceType, url: event.url, title: event.title, author: event.author, caption: event.caption, duration: event.duration };
        setState((s) => (s.phase === "running" ? { ...s, source } : s));
      } else if (event.type === "step" && event.key === "found") {
        setState((s) => (s.phase === "running" ? { ...s, found: true } : s));
      } else if (event.type === "step" && event.key === "read_page") {
        setState((s) => (s.phase === "running" ? { ...s, structured: event.structured } : s));
      } else if (event.type === "draft") {
        finished = true;
        setState((s) => ({ phase: "done", source: s.source, structured: s.phase === "running" ? s.structured : null, result: event }));
      } else if (event.type === "error") {
        finished = true;
        fail(event.message);
      }
    }
  }
  if (!finished) fail("The import stopped partway. Try again?");
}

function formatDuration(seconds: number | null): string | null {
  if (!seconds) return null;
  const s = Math.round(seconds);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

function SourceCard({ url, source }: { url: string; source: Source | null }) {
  const where = source ? SOURCE_NAME[source.sourceType] : "the internet";
  const duration = formatDuration(source?.duration ?? null);
  const caption = source?.caption || source?.title;
  return (
    <div className="polaroid">
      <span aria-hidden="true" className="tape" style={{ top: -12, left: -18, width: 86, height: 24, background: "var(--tape-mustard)", transform: "rotate(-35deg)" }} />
      <span aria-hidden="true" className="tape" style={{ top: -12, right: -18, width: 86, height: 24, background: "var(--tape-mustard)", transform: "rotate(35deg)" }} />
      <div className="frame">
        <span aria-hidden="true" className="play"><svg width="22" height="22" viewBox="0 0 24 24" fill="#2A211B"><path d="M8 5l12 7-12 7z" /></svg></span>
        {caption && (
          <span className="caption">
            {source?.author ? `@${source.author.replace(/^@/, "")} · ` : ""}“{caption}”
          </span>
        )}
      </div>
      <span className="from">from {where}{duration ? `, ${duration}` : ""}</span>
      <a href={source?.url ?? url} target="_blank" rel="noopener noreferrer">open original ↗</a>
    </div>
  );
}

function Receipt({ state, isWeb, orderNo }: { state: State; isWeb: boolean; orderNo: string }) {
  const running = state.phase === "running";
  const found = state.phase === "done" || (state.phase === "running" && state.found) || (state.phase === "error" && !!state.source);
  const draft = state.phase === "done" ? state.result.draft : null;

  const mark = (ok: boolean | null): { text: string; cls: string } => {
    if (ok === true) return { text: "OK", cls: "" };
    if (ok === false) return { text: "—", cls: "pending" };
    if (running) return { text: "…", cls: "working" };
    return { text: "×", cls: "warn" };
  };
  const afterRead = (v: boolean | undefined) => (draft ? !!v : null);

  const lines: [string, ReturnType<typeof mark>][] = isWeb
    ? [
        ["found page", mark(found ? true : null)],
        ["recipe card", mark(state.phase === "error" ? null : state.structured)],
        ["read the page", mark(draft ? true : null)],
      ]
    : [
        ["found post", mark(found ? true : null)],
        ["read caption", mark(afterRead(draft?.used_caption))],
        ["listened in", mark(afterRead(draft?.used_audio))],
        ["read on-screen", mark(afterRead(draft?.used_on_screen_text))],
      ];

  const flagged = draft?.ingredients.filter((i) => i.flagged).length ?? 0;

  return (
    <div className="receipt" aria-label="Import progress">
      <div className="center bold" style={{ letterSpacing: "0.12em" }}>RECIPE KITCHEN</div>
      <div className="center" style={{ fontSize: 12 }}>recipe pickup · order #{orderNo}</div>
      <div className="rule" />
      {lines.map(([label, m]) => (
        <div key={label} className="line"><span>{label}</span><span className={m.cls}>{m.text}</span></div>
      ))}
      <div className="rule" />
      <div className="line bold"><span>ingredients</span><span>{draft ? draft.ingredients.length : "–"}</span></div>
      <div className="line bold"><span>steps</span><span>{draft ? draft.steps.length : "–"}</span></div>
      <div className={`line bold${flagged ? " warn" : ""}`}><span>please check</span><span>{draft ? flagged : "–"}</span></div>
      <div className="center" style={{ marginTop: 12, fontSize: 12 }}>
        {state.phase === "error" ? "sorry, kitchen’s closed" : "thank you, come again"}
      </div>
    </div>
  );
}
