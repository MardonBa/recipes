import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { isAllowedEmail } from "@/lib/env";

const PUBLIC_PATHS = ["/login", "/auth/"];

// Refreshes the Supabase session on every request and keeps everyone but the
// allowlisted emails out of the app.
export async function proxy(request: NextRequest) {
  let response = NextResponse.next({ request });

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(toSet) {
          for (const { name, value } of toSet) request.cookies.set(name, value);
          response = NextResponse.next({ request });
          for (const { name, value, options } of toSet) response.cookies.set(name, value, options);
        },
      },
    },
  );

  const { data } = await supabase.auth.getClaims();
  const claims = data?.claims;
  const path = request.nextUrl.pathname;
  const isPublic = PUBLIC_PATHS.some((p) => path === p || path.startsWith(p));

  if (!claims && !isPublic) {
    return redirectWithCookies(request, response, "/login");
  }
  if (claims && !isAllowedEmail(claims.email as string | undefined) && !isPublic) {
    await supabase.auth.signOut();
    return redirectWithCookies(request, response, "/login?error=not_allowed");
  }
  if (claims && path === "/login") {
    return redirectWithCookies(request, response, "/");
  }
  return response;
}

function redirectWithCookies(request: NextRequest, from: NextResponse, to: string) {
  const res = NextResponse.redirect(new URL(to, request.url));
  for (const c of from.cookies.getAll()) res.cookies.set(c);
  return res;
}

export const config = {
  // Skip static assets and the internal video fetcher (it checks its own secret).
  matcher: ["/((?!_next/static|_next/image|favicon.ico|api/video|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)"],
};
