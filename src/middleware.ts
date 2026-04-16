import { NextResponse, type NextRequest } from 'next/server';
import { createServerClient } from '@supabase/ssr';
import type { Role } from '@/types/database';

export async function middleware(request: NextRequest) {
  const pathname = request.nextUrl.pathname;
  const isPublicRoute = pathname === '/login';

  const res = NextResponse.next({
    request: {
      headers: request.headers,
    },
  });

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  if (!supabaseUrl || !supabaseAnonKey) {
    return res;
  }

  const supabase = createServerClient(supabaseUrl, supabaseAnonKey, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet) {
        cookiesToSet.forEach(({ name, value, options }) => res.cookies.set(name, value, options));
      },
    },
  });

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    if (isPublicRoute) return res;
    const url = request.nextUrl.clone();
    url.pathname = '/login';
    return NextResponse.redirect(url);
  }

  if (isPublicRoute) {
    const url = request.nextUrl.clone();
    url.pathname = '/';
    return NextResponse.redirect(url);
  }

  const protectedPrefixes: Array<{
    prefix: string;
    roles: Role[];
  }> = [
    { prefix: '/admin/ordini', roles: ['ADMIN', 'OTB_OFFICE'] },
    { prefix: '/admin/contabilita', roles: ['ADMIN', 'OTB_OFFICE'] },
    { prefix: '/admin', roles: ['ADMIN'] },
    { prefix: '/sales/dashboard', roles: ['ADMIN', 'OTB_SALES', 'OTB_OFFICE'] },
    { prefix: '/sales', roles: ['ADMIN', 'OTB_SALES'] },
    { prefix: '/warehouse', roles: ['ADMIN', 'WAREHOUSE'] },
  ];

  const matched = protectedPrefixes.find((p) => pathname === p.prefix || pathname.startsWith(`${p.prefix}/`));
  if (!matched) return res;

  const { data: profile } = await supabase
    .from('profili')
    .select('ruolo')
    .eq('user_id', user.id)
    .maybeSingle();

  const role = profile?.ruolo as Role | undefined;
  if (!role) {
    const url = request.nextUrl.clone();
    url.pathname = '/';
    return NextResponse.redirect(url);
  }

  if (!matched.roles.includes(role)) {
    const url = request.nextUrl.clone();
    url.pathname = '/';
    return NextResponse.redirect(url);
  }

  return res;
}

export const config = {
  matcher: ['/((?!api|_next/static|_next/image|favicon.ico).*)'],
};
