"use client";

import Link from "next/link";
import { useEffect, useRef, useState, useTransition } from "react";
import { markMade, setRecipeFolder } from "@/app/actions";
import { Doodle } from "@/components/Doodle";
import { recipeLook } from "@/lib/look";
import { SOURCE_NAME, type Folder, type Ingredient, type Recipe } from "@/lib/types";

export function RecipeView({ recipe, folders }: { recipe: Recipe; folders: Folder[] }) {
  const look = recipeLook(recipe.id, recipe.title);
  const [timesMade, setTimesMade] = useState(recipe.times_made);
  const [justMade, setJustMade] = useState(false);
  const [making, startMaking] = useTransition();

  const facts = [
    recipe.prep && `PREP ${recipe.prep}`,
    recipe.cook && `COOK ${recipe.cook}`,
    recipe.servings && `SERVES ${recipe.servings}`,
  ].filter(Boolean) as string[];

  const fromVideo = recipe.source_type !== "mine" && recipe.source_url;

  return (
    <main className="page recipe-page">
      <section className="recipe-hero">
        <div className="hero-photo">
          <span aria-hidden="true" className="tape" />
          <div className="art" style={{ background: look.tint }}>
            <Doodle path={look.doodle} size={140} />
          </div>
          <span className="scrawl">{timesMade > 0 ? (justMade ? "today — nice." : "a keeper") : "not made yet"}</span>
          {timesMade > 0 && <span className="made-sticker">made it<br />{timesMade}×</span>}
        </div>

        <div className="hero-info">
          {fromVideo && (
            <span className="source-chip">
              saved from {recipe.source_author ? `${recipe.source_author.startsWith("@") || recipe.source_type === "web" ? "" : "@"}${recipe.source_author} on ` : ""}
              {SOURCE_NAME[recipe.source_type]} ·{" "}
              <a href={recipe.source_url!} target="_blank" rel="noopener noreferrer">
                {recipe.source_type === "web" ? "visit" : "watch"} ↗
              </a>
            </span>
          )}
          <h1>{recipe.title}</h1>
          {facts.length > 0 && (
            <div className="fact-tags">{facts.map((f) => <span key={f}>{f.toUpperCase()}</span>)}</div>
          )}
          <div className="hero-actions">
            <button
              type="button"
              className="sticky-button"
              disabled={making}
              onClick={() =>
                startMaking(async () => {
                  const res = await markMade(recipe.id);
                  if ("times_made" in res) {
                    setTimesMade(res.times_made);
                    setJustMade(true);
                  }
                })
              }
            >
              {making ? "noting it…" : justMade ? "made it! ✓" : "i made this!"}
            </button>
            <FolderPicker recipeId={recipe.id} folders={folders} initial={recipe.folder_id} />
            <Link href={`/recipes/${recipe.id}/edit`} className="link-button">edit</Link>
          </div>
        </div>
      </section>

      <div className="recipe-body">
        <IngredientsCard ingredients={recipe.ingredients} servings={recipe.servings} />
        <section aria-label="Method" className="method">
          <h2 className="label-tag">HOW TO MAKE IT</h2>
          {recipe.steps.map((s, i) => (
            <div key={i} className="method-step">
              <span className="step-num">
                <svg aria-hidden="true" viewBox="0 0 48 48"><path d="M24 4C10 4 4 14 5 25c1 12 11 19 21 18c12-1 18-10 17-21C42 11 33 4 20 6" fill="none" stroke="#A33520" strokeWidth="2" strokeLinecap="round" /></svg>
                {i + 1}
              </span>
              <div className="body">
                <p>{s.text}</p>
                {s.timer_minutes ? <StepTimer minutes={s.timer_minutes} /> : null}
              </div>
            </div>
          ))}
          {recipe.steps.length === 0 && <p className="hand" style={{ fontSize: 24 }}>no steps written down yet. <Link href={`/recipes/${recipe.id}/edit`}>add some?</Link></p>}
        </section>
      </div>
    </main>
  );
}

function FolderPicker({ recipeId, folders, initial }: { recipeId: string; folders: Folder[]; initial: string | null }) {
  const [value, setValue] = useState(initial ?? "");
  const [pending, start] = useTransition();
  if (folders.length === 0) return null;
  return (
    <label className="folder-picker">
      <span className="sr-only">Folder</span>
      <select
        className="hand-select"
        value={value}
        disabled={pending}
        onChange={(e) => {
          const next = e.target.value;
          setValue(next);
          start(async () => { await setRecipeFolder(recipeId, next || null); });
        }}
      >
        <option value="">+ folder</option>
        {folders.map((f) => <option key={f.id} value={f.id}>in: {f.name}</option>)}
      </select>
    </label>
  );
}

function IngredientsCard({ ingredients, servings }: { ingredients: Ingredient[]; servings: string | null }) {
  const [checked, setChecked] = useState<Set<number>>(() => new Set());
  const toggle = (i: number) =>
    setChecked((prev) => {
      const next = new Set(prev);
      if (next.has(i)) next.delete(i);
      else next.add(i);
      return next;
    });

  // Keep ingredients in their original order, starting a new heading whenever the group changes.
  const rows: ({ kind: "group"; name: string } | { kind: "item"; i: number; ing: Ingredient })[] = [];
  let lastGroup: string | null = null;
  ingredients.forEach((ing, i) => {
    if (ing.group && ing.group !== lastGroup) rows.push({ kind: "group", name: ing.group });
    lastGroup = ing.group;
    rows.push({ kind: "item", i, ing });
  });

  return (
    <section aria-label="Ingredients" className="sheet ingredients-card">
      <span aria-hidden="true" className="tape" style={{ left: 24, transform: "rotate(-6deg)" }} />
      <span aria-hidden="true" className="tape" style={{ right: 24, transform: "rotate(5deg)" }} />
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12 }}>
        <h2>ingredients</h2>
        {servings && <span className="typewriter" style={{ fontSize: 14 }}>for {servings}</span>}
      </div>
      <div className="ingredients-list">
        {rows.map((row, k) =>
          row.kind === "group" ? (
            <div key={`g${k}`} className="group-name">{row.name}</div>
          ) : (
            <label key={row.i} className={`check-row${checked.has(row.i) ? " done" : ""}`}>
              <input type="checkbox" checked={checked.has(row.i)} onChange={() => toggle(row.i)} />
              <span>{row.ing.qty && <strong>{row.ing.qty} </strong>}{row.ing.item}</span>
            </label>
          ),
        )}
      </div>
    </section>
  );
}

function StepTimer({ minutes }: { minutes: number }) {
  const total = Math.round(minutes * 60);
  const [endsAt, setEndsAt] = useState<number | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const rang = useRef(false);

  useEffect(() => {
    if (endsAt === null) return;
    const t = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(t);
  }, [endsAt]);

  const left = endsAt === null ? total : Math.max(0, Math.ceil((endsAt - now) / 1000));
  const finished = endsAt !== null && left === 0;

  useEffect(() => {
    if (finished && !rang.current) {
      rang.current = true;
      ding();
    }
  }, [finished]);

  const label = minutes >= 1 && Number.isInteger(minutes) ? `${minutes} min` : clock(total);

  let text: string;
  if (endsAt === null) text = `start ${label} timer`;
  else if (finished) text = "time’s up! (reset)";
  else text = `${clock(left)} left · stop`;

  return (
    <button
      type="button"
      className={`timer-button${finished ? " finished" : endsAt !== null ? " running" : ""}`}
      aria-live="polite"
      onClick={() => {
        rang.current = false;
        if (endsAt === null) {
          setNow(Date.now());
          setEndsAt(Date.now() + total * 1000);
        } else {
          setEndsAt(null);
        }
      }}
    >
      <svg aria-hidden="true" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round"><circle cx="12" cy="13" r="8" /><path d="M12 9v4l2 2M10 2h4" /></svg>
      {text}
    </button>
  );
}

function clock(seconds: number) {
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = seconds % 60;
  return h ? `${h}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}` : `${m}:${String(s).padStart(2, "0")}`;
}

/** Three short beeps when a timer runs out. */
function ding() {
  try {
    const ctx = new AudioContext();
    [0, 0.35, 0.7].forEach((t) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.frequency.value = 880;
      gain.gain.setValueAtTime(0.0001, ctx.currentTime + t);
      gain.gain.exponentialRampToValueAtTime(0.3, ctx.currentTime + t + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + t + 0.25);
      osc.connect(gain).connect(ctx.destination);
      osc.start(ctx.currentTime + t);
      osc.stop(ctx.currentTime + t + 0.3);
    });
  } catch {
    // No audio available: the button still turns red.
  }
}
