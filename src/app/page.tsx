'use client';

import { useEffect, useState } from 'react';
import { supabase } from '@/lib/supabase';
import { useRouter } from 'next/navigation';
import { Profile } from '@/types/database';

export default function HomePage() {
  const [profile, setProfile] = useState<Profile | null>(null);
  const [loading, setLoading] = useState(true);
  const router = useRouter();

  useEffect(() => {
    async function fetchProfile() {
      const { data: { session } } = await supabase.auth.getSession();
      
      if (session) {
        const { data } = await supabase
          .from('profili')
          .select('*')
          .eq('user_id', session.user.id)
          .maybeSingle();
        
        if (data) setProfile(data);
      }
      setLoading(false);
    }

    fetchProfile();
  }, []);

  const handleLogout = async () => {
    await supabase.auth.signOut();
    router.push('/login');
    router.refresh();
  };

  if (loading) return (
    <div className="flex items-center justify-center min-h-screen">
      <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600"></div>
    </div>
  );

  if (!profile && !loading) return (
    <div className="flex flex-col items-center justify-center min-h-screen bg-slate-50 p-6 text-center">
      <h1 className="text-2xl font-bold text-slate-900 mb-4">Benvenuto nel Sistema OTB</h1>
      <p className="text-slate-600 mb-6 max-w-md">
        Sei in modalità anteprima. Per accedere alle funzioni operative, assicurati che il tuo profilo sia configurato su Supabase.
      </p>
      
      <div className="grid grid-cols-1 md:grid-cols-4 gap-6 w-full max-w-6xl">
        <div className="p-6 bg-white rounded-xl shadow-sm border-2 border-slate-900 cursor-pointer" onClick={() => router.push('/admin')}>
          <h2 className="text-lg font-bold text-slate-900 mb-2">Admin</h2>
          <p className="text-sm text-slate-600">Rubrica clienti, prodotti, listini.</p>
        </div>
        <div className="p-6 bg-white rounded-xl shadow-sm border-2 border-blue-500 cursor-pointer" onClick={() => router.push('/sales')}>
          <h2 className="text-lg font-bold text-slate-900 mb-2">Vai al POS</h2>
            <p className="text-sm text-slate-600">Prova l&apos;inserimento ordini.</p>
        </div>
        <div className="p-6 bg-white rounded-xl shadow-sm border-2 border-green-500 cursor-pointer" onClick={() => router.push('/warehouse')}>
          <h2 className="text-lg font-bold text-slate-900 mb-2">Vai al Magazzino</h2>
          <p className="text-sm text-slate-600">Prova la spunta prodotti.</p>
        </div>
        <div className="p-6 bg-white rounded-xl shadow-sm border-2 border-purple-500 cursor-pointer" onClick={() => router.push('/sales/dashboard')}>
          <h2 className="text-lg font-bold text-slate-900 mb-2">Vai alla Mappa</h2>
          <p className="text-sm text-slate-600">Visualizza i clienti.</p>
        </div>
      </div>

      <button 
        onClick={handleLogout}
        className="mt-10 px-4 py-2 bg-slate-800 text-white rounded-md hover:bg-slate-700"
      >
        Torna al Login
      </button>
    </div>
  );

  return (
    <div className="min-h-screen bg-slate-50">
      {/* Navbar Semplice */}
      <nav className="bg-white border-b border-slate-200 px-6 py-4 flex justify-between items-center">
        <h1 className="text-xl font-bold text-slate-900">SOL-Promotion</h1>
        <div className="flex items-center gap-4">
          <span className="text-sm font-medium text-slate-700">Ciao, {profile?.nome} ({profile?.ruolo})</span>
          <button 
            onClick={handleLogout}
            className="px-3 py-1.5 text-xs font-semibold text-white bg-slate-800 rounded-md hover:bg-slate-700 transition-colors"
          >
            Esci
          </button>
        </div>
      </nav>

      {/* Main Content */}
      <main className="max-w-7xl mx-auto p-6 grid grid-cols-1 md:grid-cols-3 gap-6">
        {/* Card per Admin */}
        {(profile?.ruolo === 'ADMIN') && (
          <div className="p-6 bg-white rounded-xl shadow-sm border border-slate-200 hover:border-blue-500 transition-colors cursor-pointer" onClick={() => router.push('/admin')}>
            <h2 className="text-lg font-bold text-slate-900 mb-2">Pannello Admin</h2>
            <p className="text-sm text-slate-600">Gestione utenti, prodotti e analisi finanziaria completa.</p>
          </div>
        )}

        {/* Card per Sales/Admin */}
        {(profile?.ruolo === 'ADMIN' || profile?.ruolo === 'OTB_SALES') && (
          <div className="p-6 bg-white rounded-xl shadow-sm border border-slate-200 hover:border-blue-500 transition-colors cursor-pointer" onClick={() => router.push('/sales')}>
            <h2 className="text-lg font-bold text-slate-900 mb-2">Vendite & Dashboard</h2>
            <p className="text-sm text-slate-600">Inserimento ordini POS, dashboard geografica e monitoraggio promozioni.</p>
          </div>
        )}

        {/* Card per Warehouse/Admin */}
        {(profile?.ruolo === 'ADMIN' || profile?.ruolo === 'WAREHOUSE') && (
          <div className="p-6 bg-white rounded-xl shadow-sm border border-slate-200 hover:border-blue-500 transition-colors cursor-pointer" onClick={() => router.push('/warehouse')}>
            <h2 className="text-lg font-bold text-slate-900 mb-2">Magazzino & Logistica</h2>
            <p className="text-sm text-slate-600">Gestione ordini in preparazione, spunta prodotti e generazione documenti (DDT).</p>
          </div>
        )}

        {/* Card per Segreteria (OTB_OFFICE) */}
        {(profile?.ruolo === 'OTB_OFFICE') && (
          <div className="p-6 bg-white rounded-xl shadow-sm border border-slate-200 hover:border-blue-500 transition-colors cursor-pointer" onClick={() => router.push('/admin/ordini')}>
            <h2 className="text-lg font-bold text-slate-900 mb-2">Ordini</h2>
            <p className="text-sm text-slate-600">Ricerca ordini, storico processati, export CSV.</p>
          </div>
        )}
        {(profile?.ruolo === 'OTB_OFFICE') && (
          <div className="p-6 bg-white rounded-xl shadow-sm border border-slate-200 hover:border-blue-500 transition-colors cursor-pointer" onClick={() => router.push('/admin/contabilita')}>
            <h2 className="text-lg font-bold text-slate-900 mb-2">Contabilità</h2>
            <p className="text-sm text-slate-600">KPI, trend settimanale/mensile, top clienti, export CSV.</p>
          </div>
        )}
        {(profile?.ruolo === 'OTB_OFFICE') && (
          <div className="p-6 bg-white rounded-xl shadow-sm border border-slate-200 hover:border-blue-500 transition-colors cursor-pointer" onClick={() => router.push('/sales/dashboard')}>
            <h2 className="text-lg font-bold text-slate-900 mb-2">Dashboard (Mappa)</h2>
            <p className="text-sm text-slate-600">Analisi geografica e visualizzazione clienti.</p>
          </div>
        )}
      </main>
    </div>
  );
}
