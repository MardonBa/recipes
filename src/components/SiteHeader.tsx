import Link from "next/link";
import type { ReactNode } from "react";

/** The top bar: wordmark, nav, an optional middle (search), and sign out. */
export function SiteHeader({ children, backLink }: { children?: ReactNode; backLink?: boolean }) {
  return (
    <header className="site-header">
      <Link href="/" className="wordmark">RECIPES</Link>
      <nav aria-label="Main" className="site-nav">
        {backLink ? (
          <Link href="/">← recipes</Link>
        ) : (
          <Link href="/" className="circled" aria-current="page">
            recipes
            <svg aria-hidden="true" viewBox="0 0 120 50" preserveAspectRatio="none">
              <path d="M8 28C10 10 60 4 104 10c14 3 14 26-6 32C70 50 20 46 10 34" fill="none" stroke="#C23B22" strokeWidth="2.4" strokeLinecap="round" />
            </svg>
          </Link>
        )}
      </nav>
      {children ?? <span className="header-spacer" />}
      <form action="/auth/signout" method="post" className="signout">
        <button type="submit">sign out</button>
      </form>
    </header>
  );
}
