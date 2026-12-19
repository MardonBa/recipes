"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState, useTransition, type FormEvent } from "react";
import { createFolder } from "@/app/actions";
import { SiteHeader } from "@/components/SiteHeader";
import { Doodle } from "@/components/Doodle";
import { folderLook, recipeLook } from "@/lib/look";
import { SOURCE_LABEL, type Folder, type Recipe } from "@/lib/types";

type Filter = "everything" | "videos" | "mine" | "never";
const FILTERS: [Filter, string][] = [
  ["everything", "everything"],
  ["videos", "from videos"],
  ["mine", "mine"],
  ["never", "never made"],
];
const VIDEO_SOURCES = new Set(["tiktok", "instagram", "youtube"]);

export function LibraryView({ recipes, folders: initialFolders }: { recipes: Recipe[]; folders: Folder[] }) {
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<Filter>("everything");
  const [folderId, setFolderId] = useState<string | null>(null);
  const [folders, setFolders] = useState(initialFolders);
  const [link, setLink] = useState("");

  const counts = useMemo(() => {
    const c = new Map<string, number>();
    for (const r of recipes) if (r.folder_id) c.set(r.folder_id, (c.get(r.folder_id) ?? 0) + 1);
    return c;
  }, [recipes]);

  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    return recipes.filter((r) => {
      if (folderId && r.folder_id !== folderId) return false;
      if (filter === "videos" && !VIDEO_SOURCES.has(r.source_type)) return false;
      if (filter === "mine" && r.source_type !== "mine") return false;
      if (filter === "never" && r.times_made > 0) return false;
      if (!q) return true;
      const haystack = [r.title, r.source_type, SOURCE_LABEL[r.source_type], r.source_author ?? "", ...r.ingredients.map((i) => i.item)]
        .join(" ")
        .toLowerCase();
      return q.split(/\s+/).every((word) => haystack.includes(word));
    });
  }, [recipes, query, filter, folderId]);

  function submitLink(e: FormEvent) {
    e.preventDefault();
    if (link.trim()) router.push(`/import?url=${encodeURIComponent(link.trim())}`);
  }

  const folderName = folders.find((f) => f.id === folderId)?.name;
  const heading = folderName
    ? `${folderName}: ${shown.length}`
    : `all ${recipes.length} recipe${recipes.length === 1 ? "" : "s"}`;

  return (
    <>
      <SiteHeader>
        <label className="search">
          <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#2A211B" strokeWidth="2.2" strokeLinecap="round"><circle cx="11" cy="11" r="7" /><path d="M20 20l-3.5-3.5" /></svg>
          <input aria-label="Search recipes" placeholder="search… “garlic”, “tiktok pasta”" value={query} onChange={(e) => setQuery(e.target.value)} />
        </label>
        <Link href="/recipes/new" className="pill">+ write one</Link>
      </SiteHeader>

      <main className="page library">
        <section aria-label="Import a recipe" className="sheet import-card torn-bottom">
          <span className="tape" style={{ top: 10, left: "50%", width: 120, height: 26, marginLeft: -60, background: "var(--tape-pink)", transform: "rotate(-3deg)" }} />
          <h1>what are we cooking today?</h1>
          <p>Paste a reel, a TikTok or any recipe link. We write it down for you, so no more pausing and squinting at the screen.</p>
          <form className="import-form" onSubmit={submitLink}>
            <label>
              <span className="sr-only">Recipe link</span>
              <input className="underline-input" type="url" inputMode="url" required placeholder="paste the link here" value={link} onChange={(e) => setLink(e.target.value)} />
            </label>
            <button type="submit" className="stamp-button">GET IT →</button>
          </form>
          <p className="works-with">works with instagram, tiktok, youtube + blogs · or <Link href="/recipes/new">write your own</Link></p>
        </section>

        <div className="shelf">
          <aside aria-label="Folders" className="recipe-box">
            <h2 className="label-tag">RECIPE BOX</h2>
            <div className="folder-tabs">
              <FolderTab name="everything" count={recipes.length} index={0} pressed={folderId === null} onClick={() => setFolderId(null)} />
              {folders.map((f, i) => (
                <FolderTab key={f.id} name={f.name} count={counts.get(f.id) ?? 0} index={i + 1} pressed={folderId === f.id} onClick={() => setFolderId(folderId === f.id ? null : f.id)} />
              ))}
            </div>
            <NewFolder onCreated={(f) => setFolders((all) => [...all, f])} />
          </aside>

          <section aria-label="Recipes" className="recipes-area">
            <div className="recipes-head">
              <h2>{heading}</h2>
              <div role="group" aria-label="Filter" className="filters">
                {FILTERS.map(([key, label]) => (
                  <button key={key} type="button" aria-pressed={filter === key} onClick={() => setFilter(key)}>{label}</button>
                ))}
              </div>
            </div>
            <div className="card-grid">
              {shown.map((r) => <RecipeCard key={r.id} recipe={r} />)}
              {shown.length === 0 && (
                <p className="empty-note">
                  {recipes.length === 0 ? "nothing in the box yet. paste a link up top ↑" : "nothing matches. try another word?"}
                </p>
              )}
            </div>
          </section>
        </div>
      </main>
    </>
  );
}

function FolderTab({ name, count, index, pressed, onClick }: { name: string; count: number; index: number; pressed: boolean; onClick: () => void }) {
  const look = folderLook(index);
  return (
    <button type="button" className="folder-tab" aria-pressed={pressed} onClick={onClick} style={{ background: look.paper, transform: `rotate(${look.tilt})` }}>
      <span aria-hidden="true" className="hole" />
      {name}
      <span className="count">{count}</span>
    </button>
  );
}

function NewFolder({ onCreated }: { onCreated: (f: Folder) => void }) {
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  if (!open) {
    return <button type="button" className="link-button wavy" style={{ alignSelf: "flex-start" }} onClick={() => setOpen(true)}>+ new folder</button>;
  }
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        start(async () => {
          const res = await createFolder(name);
          if ("error" in res) return setError(res.error);
          onCreated(res);
          setName("");
          setError(null);
          setOpen(false);
        });
      }}
    >
      <div className="new-folder">
        <label className="sr-only" htmlFor="new-folder-name">Folder name</label>
        <input id="new-folder-name" autoFocus value={name} onChange={(e) => setName(e.target.value)} placeholder="folder name" maxLength={60} />
        <button type="submit" className="link-button" disabled={pending}>add</button>
        <button type="button" className="link-button" onClick={() => setOpen(false)}>✕</button>
      </div>
      {error && <p className="error-note" role="alert">{error}</p>}
    </form>
  );
}

function RecipeCard({ recipe: r }: { recipe: Recipe }) {
  const look = recipeLook(r.id, r.title);
  const time = r.cook || r.prep;
  const meta = [time, r.times_made === 0 ? "not yet" : null].filter(Boolean).join(" · ");
  return (
    <Link href={`/recipes/${r.id}`} className="recipe-card" style={{ transform: `rotate(${look.tilt})` }}>
      <span aria-hidden="true" className="tape" style={{ background: look.tape, transform: `rotate(${look.tapeTilt})` }} />
      <div className="art" style={{ background: look.tint }}>
        <Doodle path={look.doodle} />
        <span className="source-tag">{SOURCE_LABEL[r.source_type]}</span>
      </div>
      <span className="title">{r.title}</span>
      {meta && <span className="meta">{meta}</span>}
      {r.times_made > 0 && <span className="made-badge" aria-label={`made ${r.times_made} times`}>{r.times_made}×</span>}
    </Link>
  );
}
