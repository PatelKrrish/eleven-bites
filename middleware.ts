import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { getSupabaseConfig } from "@/lib/supabase/config";

export async function middleware(request: NextRequest) {
  const isCustomer = request.cookies.get("customer_logged_in")?.value === "true";
  const loginUrl = new URL("/staff/login", request.url);
  loginUrl.searchParams.set("next", request.nextUrl.pathname);

  if (isCustomer) {
    return NextResponse.redirect(loginUrl);
  }

  const { url, key, configured } = getSupabaseConfig();

  const isGuestAdmin = request.cookies.get("guest_admin")?.value === "true";
  if (!configured && isGuestAdmin) {
    return NextResponse.next();
  }

  if (!configured || !url || !key) {
    loginUrl.searchParams.set("setup", "required");
    return NextResponse.redirect(loginUrl);
  }

  let response = NextResponse.next({ request });
  const supabase = createServerClient(url, key, {
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll: cookies => {
        cookies.forEach(({ name, value }) => request.cookies.set(name, value));
        response = NextResponse.next({ request });
        cookies.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
      }
    }
  });

  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.redirect(loginUrl);

  const { data: staff } = await supabase.from("staff_profiles").select("role, active").eq("id", user.id).maybeSingle();
  if (!staff?.active || !["owner", "staff"].includes(staff.role)) {
    await supabase.auth.signOut();
    loginUrl.searchParams.set("error", "not_staff");
    return NextResponse.redirect(loginUrl);
  }

  return response;
}

export const config = { matcher: ["/admin", "/admin/:path*"] };
