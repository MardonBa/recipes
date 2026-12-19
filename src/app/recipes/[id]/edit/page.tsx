import { Suspense } from "react";
import { notFound } from "next/navigation";
import { getFolders, getRecipe } from "@/lib/data";
import { SiteHeader } from "@/components/SiteHeader";
import { RecipeForm } from "@/components/RecipeForm";

export default function EditRecipePage({ params }: PageProps<"/recipes/[id]/edit">) {
  return (
    <>
      <SiteHeader backLink />
      <main className="page">
        <section aria-label="Edit recipe" className="sheet review-sheet" style={{ maxWidth: 900 }}>
          <span aria-hidden="true" className="margin-line" />
          <Suspense fallback={<p className="hand" style={{ fontSize: 28 }}>finding the page…</p>}>
            <EditForm params={params} />
          </Suspense>
        </section>
      </main>
    </>
  );
}

async function EditForm({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const [recipe, folders] = await Promise.all([getRecipe(id), getFolders()]);
  if (!recipe) notFound();
  return (
    <RecipeForm
      recipeId={recipe.id}
      folders={folders}
      kicker="fix it up ↓"
      saveLabel="save changes"
      cancelHref={`/recipes/${recipe.id}`}
      initial={{
        title: recipe.title,
        folder_id: recipe.folder_id,
        source_type: recipe.source_type,
        source_url: recipe.source_url,
        source_author: recipe.source_author,
        servings: recipe.servings ?? "",
        prep: recipe.prep ?? "",
        cook: recipe.cook ?? "",
        ingredients: recipe.ingredients,
        steps: recipe.steps,
      }}
    />
  );
}
