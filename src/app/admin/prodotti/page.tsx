'use client';

import { useEffect, useMemo, useState } from 'react';
import { supabase } from '@/lib/supabase';
import type { Prodotto } from '@/types/database';

type ProdottoForm = {
  id?: string;
  nome_prodotto: string;
  formato: string;
  prezzo_base: string;
  categoria_prodotto: string;
  pezzi_per_cartone: string;
  iva_percentuale: string;
};

const emptyForm: ProdottoForm = {
  nome_prodotto: '',
  formato: '',
  prezzo_base: '',
  categoria_prodotto: '',
  pezzi_per_cartone: '',
  iva_percentuale: '4',
};

export default function AdminProdottiPage() {
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [prodotti, setProdotti] = useState<Prodotto[]>([]);
  const [query, setQuery] = useState('');
  const [form, setForm] = useState<ProdottoForm>(emptyForm);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return prodotti;
    return prodotti.filter((p) => {
      return (
        p.nome_prodotto.toLowerCase().includes(q) ||
        (p.formato ?? '').toLowerCase().includes(q) ||
        (p.categoria_prodotto ?? '').toLowerCase().includes(q)
      );
    });
  }, [prodotti, query]);

  async function refresh() {
    setLoading(true);
    setError(null);
    const { data, error } = await supabase.from('prodotti').select('*').order('nome_prodotto');
    if (error) {
      setError(error.message);
      setProdotti([]);
      setLoading(false);
      return;
    }
    setProdotti((data as Prodotto[]) ?? []);
    setLoading(false);
  }

  useEffect(() => {
    refresh();
  }, []);

  const onEdit = (p: Prodotto) => {
    setForm({
      id: p.id,
      nome_prodotto: p.nome_prodotto,
      formato: p.formato ?? '',
      prezzo_base: String(p.prezzo_base),
      categoria_prodotto: p.categoria_prodotto ?? '',
      pezzi_per_cartone: p.pezzi_per_cartone != null ? String(p.pezzi_per_cartone) : '',
      iva_percentuale: p.iva_percentuale != null ? String(p.iva_percentuale) : '4',
    });
  };

  const onReset = () => {
    setForm(emptyForm);
    setError(null);
  };

  const onSave = async () => {
    setSaving(true);
    setError(null);

    const prezzo = Number(form.prezzo_base);
    const iva = Number(form.iva_percentuale);
    if (!form.nome_prodotto.trim()) {
      setError('Nome prodotto obbligatorio.');
      setSaving(false);
      return;
    }
    if (!Number.isFinite(prezzo) || prezzo <= 0) {
      setError('Prezzo base non valido.');
      setSaving(false);
      return;
    }
    if (!Number.isFinite(iva) || iva < 0 || iva > 30) {
      setError('IVA non valida.');
      setSaving(false);
      return;
    }

    const payload = {
      nome_prodotto: form.nome_prodotto.trim(),
      formato: form.formato.trim(),
      prezzo_base: prezzo,
      categoria_prodotto: form.categoria_prodotto.trim(),
      pezzi_per_cartone: form.pezzi_per_cartone.trim() ? Number(form.pezzi_per_cartone) : null,
      iva_percentuale: iva,
    };

    const response = form.id
      ? await supabase.from('prodotti').update(payload).eq('id', form.id)
      : await supabase.from('prodotti').insert(payload);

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
    const { error } = await supabase.from('prodotti').delete().eq('id', id);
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
              <h1 className="text-2xl font-black text-slate-900">Catalogo Prodotti</h1>
              <p className="text-sm text-slate-500">Gestione prezzi e formati per il POS.</p>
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
            placeholder="Cerca per nome, formato o categoria..."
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
                <div className="p-4 text-sm text-slate-500">Nessun prodotto trovato.</div>
              ) : (
                filtered.map((p) => (
                  <div key={p.id} className="p-4 flex items-start justify-between gap-4">
                    <button onClick={() => onEdit(p)} className="text-left flex-1">
                      <div className="font-bold text-slate-900">{p.nome_prodotto}</div>
                      <div className="text-xs text-slate-500">
                        {p.formato} • €{Number(p.prezzo_base).toFixed(2)}
                        {p.categoria_prodotto ? ` • ${p.categoria_prodotto}` : ''}
                        {p.pezzi_per_cartone ? ` • Cartone ${p.pezzi_per_cartone}` : ''}
                        {p.iva_percentuale != null ? ` • IVA ${p.iva_percentuale}%` : ''}
                      </div>
                    </button>
                    <button
                      onClick={() => onDelete(p.id)}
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
            <h2 className="text-xl font-black text-slate-900">{form.id ? 'Modifica Prodotto' : 'Nuovo Prodotto'}</h2>
            <button
              onClick={onReset}
              className="px-3 py-2 text-xs font-bold uppercase tracking-wider bg-slate-100 text-slate-700 rounded-lg hover:bg-slate-200"
            >
              Reset
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="md:col-span-2">
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-400 mb-2">
                Nome Prodotto
              </label>
              <input
                className="w-full px-4 py-3 rounded-xl border border-slate-200"
                value={form.nome_prodotto}
                onChange={(e) => setForm((f) => ({ ...f, nome_prodotto: e.target.value }))}
              />
            </div>

            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-400 mb-2">Formato</label>
              <input
                className="w-full px-4 py-3 rounded-xl border border-slate-200"
                value={form.formato}
                onChange={(e) => setForm((f) => ({ ...f, formato: e.target.value }))}
              />
            </div>

            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-400 mb-2">Prezzo Base</label>
              <input
                className="w-full px-4 py-3 rounded-xl border border-slate-200"
                value={form.prezzo_base}
                onChange={(e) => setForm((f) => ({ ...f, prezzo_base: e.target.value }))}
              />
            </div>

            <div className="md:col-span-2">
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-400 mb-2">
                Categoria Prodotto
              </label>
              <input
                className="w-full px-4 py-3 rounded-xl border border-slate-200"
                value={form.categoria_prodotto}
                onChange={(e) => setForm((f) => ({ ...f, categoria_prodotto: e.target.value }))}
              />
            </div>

            <div className="md:col-span-2">
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-400 mb-2">
                Pezzi per Cartone
              </label>
              <input
                className="w-full px-4 py-3 rounded-xl border border-slate-200"
                placeholder="6, 8, 10..."
                value={form.pezzi_per_cartone}
                onChange={(e) => setForm((f) => ({ ...f, pezzi_per_cartone: e.target.value }))}
              />
            </div>

            <div className="md:col-span-2">
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-400 mb-2">IVA (%)</label>
              <input
                className="w-full px-4 py-3 rounded-xl border border-slate-200"
                value={form.iva_percentuale}
                onChange={(e) => setForm((f) => ({ ...f, iva_percentuale: e.target.value }))}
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

