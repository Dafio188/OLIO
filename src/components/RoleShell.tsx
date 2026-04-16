'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useMemo, useState } from 'react';
import { supabase } from '@/lib/supabase';
import type { Profile, Role } from '@/types/database';

type NavItem = {
  label: string;
  href: string;
  roles: Role[];
};

const navItems: NavItem[] = [
  { label: 'Home', href: '/', roles: ['ADMIN', 'OTB_SALES', 'WAREHOUSE', 'OTB_OFFICE'] },
  { label: 'Admin', href: '/admin', roles: ['ADMIN'] },
  { label: 'Ordini', href: '/admin/ordini', roles: ['ADMIN', 'OTB_OFFICE'] },
  { label: 'Contabilità', href: '/admin/contabilita', roles: ['ADMIN', 'OTB_OFFICE'] },
  { label: 'Clienti', href: '/admin/clienti', roles: ['ADMIN'] },
  { label: 'Prodotti', href: '/admin/prodotti', roles: ['ADMIN'] },
  { label: 'Listini', href: '/admin/listini', roles: ['ADMIN'] },
  { label: 'Vendite (POS)', href: '/sales', roles: ['ADMIN', 'OTB_SALES'] },
  { label: 'Dashboard (Mappa)', href: '/sales/dashboard', roles: ['ADMIN', 'OTB_SALES', 'OTB_OFFICE'] },
  { label: 'Magazzino', href: '/warehouse', roles: ['ADMIN', 'WAREHOUSE'] },
];

function isActive(pathname: string, href: string) {
  if (href === '/') return pathname === '/';
  return pathname === href || pathname.startsWith(`${href}/`);
}

export default function RoleShell({ children }: { children: React.ReactNode }) {
  const [loading, setLoading] = useState(true);
  const [profile, setProfile] = useState<Profile | null>(null);
  const router = useRouter();
  const pathname = usePathname();

  useEffect(() => {
    let cancelled = false;

    async function load() {
      const {
        data: { session },
      } = await supabase.auth.getSession();

      if (!session) {
        router.replace('/login');
        return;
      }

      const { data } = await supabase
        .from('profili')
        .select('*')
        .eq('user_id', session.user.id)
        .maybeSingle();

      if (cancelled) return;
      setProfile((data as Profile) ?? null);
      setLoading(false);
    }

    load();
    return () => {
      cancelled = true;
    };
  }, [router]);

  const visibleNavItems = useMemo(() => {
    if (!profile) return navItems.filter((i) => i.href === '/');
    return navItems.filter((i) => i.roles.includes(profile.ruolo));
  }, [profile]);

  const handleLogout = async () => {
    await supabase.auth.signOut();
    router.replace('/login');
    router.refresh();
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-screen bg-slate-50">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600" />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50">
      <header className="bg-white border-b border-slate-200">
        <div className="max-w-7xl mx-auto px-6 py-4 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="text-xl font-black tracking-tight text-slate-900">SOL-Promotion</div>
            {profile ? (
              <div className="text-xs font-bold uppercase tracking-wider text-slate-500">
                {profile.nome} · {profile.ruolo}
              </div>
            ) : (
              <div className="text-xs font-bold uppercase tracking-wider text-amber-600">Profilo non configurato</div>
            )}
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={handleLogout}
              className="px-3 py-2 text-xs font-bold uppercase tracking-wider bg-red-600 text-white rounded-lg hover:bg-red-700"
            >
              Esci
            </button>
          </div>
        </div>
      </header>

      <div className="max-w-7xl mx-auto p-6 grid grid-cols-1 lg:grid-cols-[260px_1fr] gap-6">
        <aside className="bg-white border border-slate-200 rounded-2xl p-3 h-fit">
          <nav className="flex flex-col gap-1">
            {visibleNavItems.map((item) => {
              const active = isActive(pathname, item.href);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={[
                    'px-4 py-3 rounded-xl text-sm font-bold transition-colors',
                    active ? 'bg-slate-900 text-white' : 'text-slate-700 hover:bg-slate-100',
                  ].join(' ')}
                >
                  {item.label}
                </Link>
              );
            })}
          </nav>
        </aside>

        <main className="bg-white border border-slate-200 rounded-2xl p-6">{children}</main>
      </div>
    </div>
  );
}
