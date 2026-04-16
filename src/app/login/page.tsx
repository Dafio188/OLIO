'use client';

import { useState } from 'react';
import { supabase } from '@/lib/supabase';

export default function LoginPage() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleLogin = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (loading) return;
    setLoading(true);
    setError(null);

    try {
      const { data, error } = await supabase.auth.signInWithPassword({
        email,
        password,
      });

      if (error) {
        setError(error.message);
        setLoading(false);
      } else {
        if (!data.session) {
          setError('Accesso non riuscito: sessione mancante.');
          setLoading(false);
          return;
        }
        window.location.assign('/');
      }
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Errore sconosciuto';
      setError('Errore di rete: ' + message);
      setLoading(false);
    }
  };

  return (
    <div className="flex items-center justify-center min-h-screen bg-slate-100">
      <div className="w-full max-w-md p-10 bg-white rounded-2xl shadow-2xl border border-slate-200">
        <div className="text-center mb-10">
          <h1 className="text-4xl font-black tracking-tighter text-slate-900 mb-2">SOL-Promotion</h1>
          <p className="text-slate-500 font-medium">Oliveti Terra di Bari</p>
        </div>

        <div className="space-y-6">
          <div>
            <label className="block text-xs font-bold uppercase tracking-wider text-slate-400 mb-2">Email Aziendale</label>
            <input
              type="text"
              className="w-full px-4 py-4 bg-slate-50 border-2 border-slate-100 rounded-xl focus:border-blue-500 focus:outline-none text-slate-900 font-bold transition-all"
              placeholder="fio.davide@gmail.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </div>
          
          <div>
            <label className="block text-xs font-bold uppercase tracking-wider text-slate-400 mb-2">Password</label>
            <input
              type="password"
              className="w-full px-4 py-4 bg-slate-50 border-2 border-slate-100 rounded-xl focus:border-blue-500 focus:outline-none text-slate-900 font-bold transition-all"
              placeholder="••••••••"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </div>

          {error && (
            <div className="p-4 text-sm font-bold text-red-500 bg-red-50 rounded-xl border-2 border-red-100">
              ⚠️ {error}
            </div>
          )}

          <button
            onClick={() => handleLogin()}
            disabled={loading}
            className="w-full py-5 bg-blue-600 hover:bg-blue-700 text-white rounded-2xl font-black uppercase tracking-widest shadow-xl shadow-blue-100 active:scale-[0.98] transition-all disabled:bg-slate-200"
          >
            {loading ? 'Verifica in corso...' : 'Entra nel Sistema'}
          </button>
        </div>
      </div>
    </div>
  );
}
