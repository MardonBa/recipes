import { Suspense } from "react";
import { getFolders } from "@/lib/data";
import { SiteHeader } from "@/components/SiteHeader";
import { RecipeForm } from "@/components/RecipeForm";

export default function NewRecipePage() {
  return (
    <>
      <SiteHeader backLink />
      <main className="page">
        <section aria-label="Write a recipe" className="sheet review-sheet" style={{ maxWidth: 900 }}>
          <span aria-hidden="true" className="margin-line" />
          <Suspense fallback={<p className="hand" style={{ fontSize: 28 }}>finding a pen…</p>}>
            <NewForm />
          </Suspense>
        </section>
      </main>
    </>
  );
}

async function NewForm() {
  const folders = await getFolders();
  return (
    <RecipeForm
      folders={folders}
      kicker="write it down ↓"
      cancelHref="/"
      initial={{
        title: "", folder_id: null, source_type: "mine", source_url: null, source_author: null,
        servings: "", prep: "", cook: "", ingredients: [], steps: [],
      }}
    />
  );
}
