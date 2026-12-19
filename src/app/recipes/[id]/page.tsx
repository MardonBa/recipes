import { Suspense } from "react";
import { notFound } from "next/navigation";
import { getFolders, getRecipe } from "@/lib/data";
import { SiteHeader } from "@/components/SiteHeader";
import { RecipeView } from "./RecipeView";

export default function RecipePage({ params }: PageProps<"/recipes/[id]">) {
  return (
    <>
      <SiteHeader backLink />
      <Suspense fallback={<main className="page"><p className="hand" style={{ fontSize: 28 }}>flipping to the page…</p></main>}>
        <RecipeLoader params={params} />
      </Suspense>
    </>
  );
}

async function RecipeLoader({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const [recipe, folders] = await Promise.all([getRecipe(id), getFolders()]);
  if (!recipe) notFound();
  return <RecipeView recipe={recipe} folders={folders} />;
}
