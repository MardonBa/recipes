"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useLayoutEffect, useRef, useState, useTransition, type ComponentProps } from "react";
import { deleteRecipe, saveRecipe } from "@/app/actions";
import type { DraftIngredient, Folder, RecipeInput, Step } from "@/lib/types";

type Props = {
  initial: RecipeInput;
  folders: Folder[];
  /** Set when editing a saved recipe. */
  recipeId?: string;
  kicker?: string;
  saveLabel?: string;
  cancelHref: string;
  cancelLabel?: string;
};

const blankIngredient = (group: string | null = null): DraftIngredient => ({ group, qty: "", item: "" });
const blankStep = (): Step => ({ text: "", timer_minutes: null });

export function RecipeForm({ initial, folders, recipeId, kicker, saveLabel = "save to my recipes", cancelHref, cancelLabel = "never mind" }: Props) {
  const router = useRouter();
  const [r, setR] = useState<RecipeInput>(() => ({
    ...initial,
    ingredients: initial.ingredients.length ? initial.ingredients : [blankIngredient()],
    steps: initial.steps.length ? initial.steps : [blankStep()],
  }));
  const [error, setError] = useState<string | null>(null);
  const [saving, startSave] = useTransition();
  const [deleting, startDelete] = useTransition();

  const set = <K extends keyof RecipeInput>(key: K, value: RecipeInput[K]) => setR((prev) => ({ ...prev, [key]: value }));
  const setIng = (i: number, patch: Partial<DraftIngredient>) =>
    set("ingredients", r.ingredients.map((x, j) => (j === i ? { ...x, ...patch } : x)));
  const setStep = (i: number, patch: Partial<Step>) => set("steps", r.steps.map((x, j) => (j === i ? { ...x, ...patch } : x)));

  const flagged = r.ingredients.filter((i) => i.flagged).length;
  const showSources = r.ingredients.some((i) => i.source);

  function save() {
    setError(null);
    startSave(async () => {
      const res = await saveRecipe(r, recipeId);
      if ("error" in res) return setError(res.error);
      router.push(`/recipes/${res.id}`);
    });
  }

  return (
    <form onSubmit={(e) => { e.preventDefault(); save(); }}>
      <div className="title-row">
        {kicker && <span className="form-kicker">{kicker}</span>}
        <label className="sr-only" htmlFor="recipe-title">Recipe name</label>
        <input id="recipe-title" className="title-input" value={r.title} onChange={(e) => set("title", e.target.value)} placeholder="what’s it called?" required maxLength={200} />
      </div>

      <div className="facts">
        <label>serves<input className="fact-input short" value={r.servings} onChange={(e) => set("servings", e.target.value)} maxLength={30} /></label>
        <label>prep<input className="fact-input" value={r.prep} onChange={(e) => set("prep", e.target.value)} placeholder="10 min" maxLength={30} /></label>
        <label>cook<input className="fact-input" value={r.cook} onChange={(e) => set("cook", e.target.value)} placeholder="30 min" maxLength={30} /></label>
      </div>

      <h2 className="label-tag form-section-title">INGREDIENTS</h2>
      <div className="ing-headers" aria-hidden="true">
        <span>AMOUNT</span><span>INGREDIENT</span><span>PART (OPTIONAL)</span><span />
      </div>
      <div className="ing-rows">
        {r.ingredients.map((ing, i) => (
          <div key={i} className={`ing-row${ing.flagged ? " flagged" : ""}`}>
            <input className="cell-input qty" aria-label={`Amount, ingredient ${i + 1}`} value={ing.qty} onChange={(e) => setIng(i, { qty: e.target.value })} placeholder="2 tbsp" />
            <input className="cell-input" aria-label={`Ingredient ${i + 1}`} value={ing.item} onChange={(e) => setIng(i, { item: e.target.value })} placeholder="honey" />
            <input className="cell-input group" aria-label={`Part of the recipe, ingredient ${i + 1}`} value={ing.group ?? ""} onChange={(e) => setIng(i, { group: e.target.value || null })} placeholder="the sauce" />
            <div className="row-actions">
              {showSources && ing.source && <span className="ing-source">{ing.source}</span>}
              <button type="button" className="icon-button" aria-label={`Remove ingredient ${i + 1}`} onClick={() => set("ingredients", r.ingredients.filter((_, j) => j !== i))}>✕</button>
            </div>
            {ing.flagged && (
              <div className="ing-note">
                <span>↳ {ing.note || "double-check this one"}</span>
                <button type="button" onClick={() => setIng(i, { flagged: false })}>looks right</button>
              </div>
            )}
          </div>
        ))}
      </div>
      <button type="button" className="link-button blue" onClick={() => set("ingredients", [...r.ingredients, blankIngredient(r.ingredients.at(-1)?.group ?? null)])}>+ add another</button>

      <h2 className="label-tag form-section-title" style={{ display: "block", width: "fit-content", transform: "rotate(0.8deg)" }}>STEPS</h2>
      <ol className="step-rows">
        {r.steps.map((s, i) => (
          <li key={i}>
            <div className="step-row">
              <GrowingTextarea className="step-text" aria-label={`Step ${i + 1}`} value={s.text} onChange={(e) => setStep(i, { text: e.target.value })} rows={2} />
              <div style={{ display: "flex", flexDirection: "column", alignItems: "flex-end" }}>
                <StepTimerField step={i + 1} minutes={s.timer_minutes} onChange={(timer_minutes) => setStep(i, { timer_minutes })} />
                <button type="button" className="icon-button" aria-label={`Remove step ${i + 1}`} onClick={() => set("steps", r.steps.filter((_, j) => j !== i))}>✕</button>
              </div>
            </div>
          </li>
        ))}
      </ol>
      <button type="button" className="link-button blue" onClick={() => set("steps", [...r.steps, blankStep()])}>+ add a step</button>

      <div className="form-footer">
        <label>
          file under
          <select className="hand-select" value={r.folder_id ?? ""} onChange={(e) => set("folder_id", e.target.value || null)}>
            <option value="">no folder</option>
            {folders.map((f) => <option key={f.id} value={f.id}>{f.name}</option>)}
          </select>
        </label>
        <button type="submit" className="pill" disabled={saving}>{saving ? "saving…" : saveLabel}</button>
        <Link href={cancelHref} className="hand" style={{ fontSize: 22 }}>{cancelLabel}</Link>
      </div>
      {flagged > 0 && <p className="error-note" style={{ marginTop: 12 }}>{flagged} highlighted {flagged === 1 ? "line needs" : "lines need"} a look before you save.</p>}
      {error && <p className="error-note" role="alert" style={{ marginTop: 12 }}>{error}</p>}

      {recipeId && (
        <div style={{ marginTop: 40 }}>
          <button
            type="button"
            className="link-button"
            style={{ color: "var(--red-ink)" }}
            disabled={deleting}
            onClick={() => {
              if (confirm("Throw this recipe out? This can’t be undone.")) startDelete(() => deleteRecipe(recipeId));
            }}
          >
            {deleting ? "throwing it out…" : "throw this recipe out"}
          </button>
        </div>
      )}
    </form>
  );
}

/** A textarea that grows to fit its text, so long steps are never clipped. */
function GrowingTextarea(props: ComponentProps<"textarea"> & { value: string }) {
  const ref = useRef<HTMLTextAreaElement>(null);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const fit = () => {
      el.style.height = "auto";
      el.style.height = `${el.scrollHeight + el.offsetHeight - el.clientHeight}px`;
    };
    fit();
    // Width changes (window resize, fonts loading) re-wrap the text.
    const observer = new ResizeObserver(fit);
    observer.observe(el.parentElement ?? el);
    return () => observer.disconnect();
  }, [props.value]);
  return <textarea ref={ref} {...props} />;
}

/** A step's timer: hidden behind "+ timer" until the step has one. */
function StepTimerField({ step, minutes, onChange }: { step: number; minutes: number | null; onChange: (minutes: number | null) => void }) {
  const [adding, setAdding] = useState(false);
  if (minutes === null && !adding) {
    return (
      <button type="button" className="link-button step-timer-add" onClick={() => setAdding(true)} aria-label={`Add a timer to step ${step}`}>
        + timer
      </button>
    );
  }
  return (
    <label className="step-timer">
      timer
      <input
        type="number" min={0} max={1440} step="any" inputMode="decimal"
        autoFocus={adding && minutes === null}
        value={minutes ?? ""}
        onChange={(e) => onChange(e.target.value ? Number(e.target.value) : null)}
        // Leaving it empty puts the "+ timer" link back.
        onBlur={(e) => { if (!e.target.value) { onChange(null); setAdding(false); } }}
        aria-label={`Timer minutes, step ${step}`}
      />
      min
    </label>
  );
}
