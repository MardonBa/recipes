import { Suspense } from "react";
import { LoginCard } from "./LoginCard";

export default function LoginPage() {
  return (
    <main className="page" style={{ display: "grid", placeItems: "center", minHeight: "100vh" }}>
      <Suspense>
        <LoginCard />
      </Suspense>
    </main>
  );
}
