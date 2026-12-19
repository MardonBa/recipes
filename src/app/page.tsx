import { Suspense } from "react";
import { getFolders, getRecipes } from "@/lib/data";
import { SiteHeader } from "@/components/SiteHeader";
import { LibraryView } from "./LibraryView";

export default function Home() {
  return (
    <Suspense
      fallback={
        <>
          <SiteHeader />
          <main className="page"><p className="hand" style={{ fontSize: 28 }}>opening the recipe box…</p></main>
        </>
      }
    >
      <Library />
    </Suspense>
  );
}

async function Library() {
  const [recipes, folders] = await Promise.all([getRecipes(), getFolders()]);
  return <LibraryView recipes={recipes} folders={folders} />;
}
