import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

function safeNextPath(raw: string | null): string {
  if (!raw || !raw.startsWith("/") || raw.startsWith("//")) {
    return "/auth/update-password";
  }
  return raw;
}

export async function GET(request: NextRequest) {
  const url = request.nextUrl.clone();
  const code = url.searchParams.get("code");
  const next = safeNextPath(url.searchParams.get("next"));

  const redirectToLoginRecoveryError = () => {
    const login = request.nextUrl.clone();
    login.pathname = "/login";
    login.searchParams.delete("code");
    login.searchParams.delete("next");
    login.searchParams.set("error", "recovery");
    return NextResponse.redirect(login);
  };

  if (!code) {
    return redirectToLoginRecoveryError();
  }

  const destination = new URL(next, request.url);
  const response = NextResponse.redirect(destination);

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value, options }) => {
            response.cookies.set(name, value, options);
          });
        },
      },
    }
  );

  const { error } = await supabase.auth.exchangeCodeForSession(code);

  if (error) {
    return redirectToLoginRecoveryError();
  }

  return response;
}
