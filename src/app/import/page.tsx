import { Suspense } from "react";
import { getFolders } from "@/lib/data";
import { SiteHeader } from "@/components/SiteHeader";
import { ImportView } from "./ImportView";

export default function ImportPage() {
  return (
    <>
      <SiteHeader backLink />
      <Suspense fallback={<main className="page"><p className="hand" style={{ fontSize: 28 }}>getting ready…</p></main>}>
        <ImportLoader />
      </Suspense>
    </>
  );
}

async function ImportLoader() {
  const folders = await getFolders();
  return <ImportView folders={folders} />;
}
