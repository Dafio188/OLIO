'use client';

import { useEffect, useMemo, useState } from 'react';
import { supabase } from '@/lib/supabase';
import type { ListinoSconto } from '@/types/database';

type Categoria = 'NEGOZIO' | 'RISTORANTE' | 'GROSSISTA';

type ListinoForm = {
  id?: string;
  categoria_cliente: Categoria;
  percentuale_sconto_default: string;
};

const emptyForm: ListinoForm = {
  categoria_cliente: 'NEGOZIO',
  percentuale_sconto_default: '0',
};

export default function AdminListiniPage() {
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [listini, setListini] = useState<ListinoSconto[]>([]);
  const [query, setQuery] = useState('');
  const [form, setForm] = useState<ListinoForm>(emptyForm);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return listini;
    return listini.filter((l) => l.categoria_cliente.toLowerCase().includes(q));
  }, [listini, query]);

  async function refresh() {
    setLoading(true);
    setError(null);
    const { data, error } = await supabase.from('listini_sconti').select('*').order('categoria_cliente');
    if (error) {
      setError(error.message);
      setListini([]);
      setLoading(false);
      return;
    }
    setListini((data as ListinoSconto[]) ?? []);
    setLoading(false);
  }

  useEffect(() => {
    refresh();
  }, []);

  const onEdit = (l: ListinoSconto) => {
    setForm({
      id: l.id,
      categoria_cliente: l.categoria_cliente as Categoria,
      percentuale_sconto_default: String(l.percentuale_sconto_default),
    });
  };

  const onReset = () => {
    setForm(emptyForm);
    setError(null);
  };

  const onSave = async () => {
    setSaving(true);
    setError(null);

    const percent = Number(form.percentuale_sconto_default);
    if (!Number.isFinite(percent) || percent < 0 || percent > 100) {
      setError('Percentuale sconto non valida (0-100).');
      setSaving(false);
      return;
    }

    const payload = {
      categoria_cliente: form.categoria_cliente,
      percentuale_sconto_default: percent,
    };

    const response = form.id
      ? await supabase.from('listini_sconti').update(payload).eq('id', form.id)
      : await supabase.from('listini_sconti').insert(payload);

    if (response.error) {
      setError(response.error.message);
      setSaving(false);
      return;
    }

    onReset();
    await refresh();
    setSaving(false);
  };

  const onDelete = async (id: string) => {
    setError(null);
    const { error } = await supabase.from('listini_sconti').delete().eq('id', id);
    if (error) {
      setError(error.message);
      return;
    }
    if (form.id === id) onReset();
    await refresh();
  };

  const handleLogout = async () => {
    await supabase.auth.signOut();
    window.location.href = '/login';
  };

  return (
    <div className="min-h-screen bg-slate-50 p-6">
      <div className="max-w-7xl mx-auto grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-6">
          <div className="flex items-center justify-between gap-4 mb-6">
            <div>
              <h1 className="text-2xl font-black text-slate-900">Listini & Sconti</h1>
              <p className="text-sm text-slate-500">Sconti di default per categoria cliente.</p>
            </div>
            <div className="flex items-center gap-2">
              <button
                onClick={() => {
                  window.location.href = '/';
                }}
                className="px-3 py-2 text-xs font-bold uppercase tracking-wider bg-slate-100 text-slate-700 rounded-lg hover:bg-slate-200"
              >
                Home
              </button>
              <button
                onClick={() => {
                  window.location.href = '/admin';
                }}
                className="px-3 py-2 text-xs font-bold uppercase tracking-wider bg-slate-100 text-slate-700 rounded-lg hover:bg-slate-200"
              >
                Admin
              </button>
              <button
                onClick={handleLogout}
                className="px-3 py-2 text-xs font-bold uppercase tracking-wider bg-red-600 text-white rounded-lg hover:bg-red-700"
              >
                Esci
              </button>
              <button
                onClick={refresh}
                className="px-3 py-2 text-xs font-bold uppercase tracking-wider bg-slate-900 text-white rounded-lg hover:bg-slate-700"
              >
                Aggiorna
              </button>
            </div>
          </div>

          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Cerca categoria..."
            className="w-full px-4 py-3 rounded-xl border border-slate-200 bg-white mb-4"
          />

          {error && (
            <div className="mb-4 p-3 rounded-xl bg-red-50 border border-red-200 text-sm text-red-700 font-semibold">
              {error}
            </div>
          )}

          {loading ? (
            <div className="text-sm text-slate-500">Caricamento...</div>
          ) : (
            <div className="divide-y divide-slate-100 border border-slate-100 rounded-xl overflow-hidden bg-white">
              {filtered.length === 0 ? (
                <div className="p-4 text-sm text-slate-500">Nessun listino trovato.</div>
              ) : (
                filtered.map((l) => (
                  <div key={l.id} className="p-4 flex items-start justify-between gap-4">
                    <button onClick={() => onEdit(l)} className="text-left flex-1">
                      <div className="font-bold text-slate-900">{l.categoria_cliente}</div>
                      <div className="text-xs text-slate-500">{Number(l.percentuale_sconto_default).toFixed(2)}%</div>
                    </button>
                    <button
                      onClick={() => onDelete(l.id)}
                      className="px-3 py-2 text-xs font-bold uppercase tracking-wider bg-red-600 text-white rounded-lg hover:bg-red-700"
                    >
                      Elimina
                    </button>
                  </div>
                ))
              )}
            </div>
          )}
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-6">
          <div className="flex items-center justify-between mb-6">
            <h2 className="text-xl font-black text-slate-900">{form.id ? 'Modifica Listino' : 'Nuovo Listino'}</h2>
            <button
              onClick={onReset}
              className="px-3 py-2 text-xs font-bold uppercase tracking-wider bg-slate-100 text-slate-700 rounded-lg hover:bg-slate-200"
            >
              Reset
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-400 mb-2">Categoria</label>
              <select
                className="w-full px-4 py-3 rounded-xl border border-slate-200 bg-white"
                value={form.categoria_cliente}
                onChange={(e) => setForm((f) => ({ ...f, categoria_cliente: e.target.value as Categoria }))}
              >
                <option value="NEGOZIO">NEGOZIO</option>
                <option value="RISTORANTE">RISTORANTE</option>
                <option value="GROSSISTA">GROSSISTA</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-400 mb-2">
                Sconto Default (%)
              </label>
              <input
                className="w-full px-4 py-3 rounded-xl border border-slate-200"
                value={form.percentuale_sconto_default}
                onChange={(e) => setForm((f) => ({ ...f, percentuale_sconto_default: e.target.value }))}
              />
            </div>

            <div className="md:col-span-2 flex justify-end mt-2">
              <button
                onClick={onSave}
                disabled={saving}
                className="px-5 py-3 rounded-xl bg-blue-600 text-white font-black uppercase tracking-widest text-xs hover:bg-blue-700 disabled:bg-slate-200"
              >
                {saving ? 'Salvataggio...' : form.id ? 'Aggiorna' : 'Crea'}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

