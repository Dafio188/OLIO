'use client';

import { useEffect, useMemo, useState } from 'react';
import { supabase } from '@/lib/supabase';
import type { Cliente } from '@/types/database';

type ClienteForm = {
  id?: string;
  ragione_sociale: string;
  p_iva: string;
  categoria: Cliente['categoria'];
  indirizzo: string;
  citta: string;
  cap: string;
  frequenza_ordine: 'CONTINUATIVO' | 'UNICO' | 'SPORADICO';
  sconto_personalizzato: string;
  email: string;
  cellulare: string;
  invia_copia_ordine: boolean;
  lat: string;
  lng: string;
  primo_ordine_effettuato: boolean;
};

const emptyForm: ClienteForm = {
  ragione_sociale: '',
  p_iva: '',
  categoria: 'NEGOZIO',
  indirizzo: '',
  citta: '',
  cap: '',
  frequenza_ordine: 'SPORADICO',
  sconto_personalizzato: '',
  email: '',
  cellulare: '',
  invia_copia_ordine: false,
  lat: '',
  lng: '',
  primo_ordine_effettuato: false,
};

export default function AdminClientiPage() {
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [clienti, setClienti] = useState<Cliente[]>([]);
  const [query, setQuery] = useState('');
  const [form, setForm] = useState<ClienteForm>(emptyForm);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return clienti;
    return clienti.filter((c) => {
      return (
        c.ragione_sociale.toLowerCase().includes(q) ||
        c.p_iva.toLowerCase().includes(q) ||
        c.categoria.toLowerCase().includes(q)
      );
    });
  }, [clienti, query]);

  async function refresh() {
    setLoading(true);
    setError(null);
    const { data, error } = await supabase.from('clienti').select('*').order('ragione_sociale');
    if (error) {
      setError(error.message);
      setClienti([]);
      setLoading(false);
      return;
    }
    setClienti((data as Cliente[]) ?? []);
    setLoading(false);
  }

  useEffect(() => {
    refresh();
  }, []);

  const onEdit = (c: Cliente) => {
    setForm({
      id: c.id,
      ragione_sociale: c.ragione_sociale,
      p_iva: c.p_iva,
      categoria: c.categoria,
      indirizzo: c.indirizzo ?? '',
      citta: c.citta ?? '',
      cap: c.cap ?? '',
      frequenza_ordine: c.frequenza_ordine ?? 'SPORADICO',
      sconto_personalizzato:
        c.sconto_personalizzato != null ? String(c.sconto_personalizzato) : '',
      email: c.email ?? '',
      cellulare: c.cellulare ?? '',
      invia_copia_ordine: Boolean(c.invia_copia_ordine),
      lat: c.lat != null ? String(c.lat) : '',
      lng: c.lng != null ? String(c.lng) : '',
      primo_ordine_effettuato: c.primo_ordine_effettuato,
    });
  };

  const onReset = () => {
    setForm(emptyForm);
    setError(null);
  };

  const onSave = async () => {
    setSaving(true);
    setError(null);

    const payload: {
      ragione_sociale: string;
      p_iva: string;
      categoria: Cliente['categoria'];
      indirizzo: string;
      citta: string | null;
      cap: string | null;
      frequenza_ordine: 'CONTINUATIVO' | 'UNICO' | 'SPORADICO' | null;
      sconto_personalizzato: number | null;
      email: string | null;
      cellulare: string | null;
      invia_copia_ordine: boolean;
      lat: number | null;
      lng: number | null;
      primo_ordine_effettuato: boolean;
    } = {
      ragione_sociale: form.ragione_sociale.trim(),
      p_iva: form.p_iva.trim(),
      categoria: form.categoria,
      indirizzo: form.indirizzo.trim(),
      citta: form.citta.trim() || null,
      cap: form.cap.trim() || null,
      frequenza_ordine: form.frequenza_ordine ?? null,
      sconto_personalizzato: form.sconto_personalizzato.trim()
        ? Number(form.sconto_personalizzato)
        : null,
      email: form.email.trim() || null,
      cellulare: form.cellulare.trim() || null,
      invia_copia_ordine: form.invia_copia_ordine,
      lat: form.lat.trim() ? Number(form.lat) : null,
      lng: form.lng.trim() ? Number(form.lng) : null,
      primo_ordine_effettuato: form.primo_ordine_effettuato,
    };

    if (!payload.ragione_sociale || !payload.p_iva) {
      setError('Ragione sociale e P.IVA sono obbligatorie.');
      setSaving(false);
      return;
    }

    const needsGeocode = payload.lat == null || payload.lng == null;
    const hasAddress = Boolean(payload.indirizzo || payload.citta || payload.cap);
    if (needsGeocode && hasAddress) {
      const resp = await fetch('/api/geocode', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          address: payload.indirizzo,
          city: payload.citta ?? '',
          cap: payload.cap ?? '',
        }),
      });

      if (!resp.ok) {
        const data = (await resp.json().catch(() => null)) as unknown;
        const message =
          typeof data === 'object' && data !== null && 'error' in data
            ? String((data as { error?: unknown }).error ?? 'Errore geocoding')
            : 'Errore geocoding';
        setError(message);
        setSaving(false);
        return;
      }

      const data = (await resp.json()) as { lat: number; lng: number };
      payload.lat = data.lat;
      payload.lng = data.lng;
      setForm((f) => ({ ...f, lat: String(data.lat), lng: String(data.lng) }));
    }

    const response = form.id
      ? await supabase.from('clienti').update(payload).eq('id', form.id)
      : await supabase.from('clienti').insert(payload);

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
    const { error } = await supabase.from('clienti').delete().eq('id', id);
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

  const onGeocode = async () => {
    setError(null);
    const body = {
      address: form.indirizzo,
      city: form.citta,
      cap: form.cap,
    };

    const resp = await fetch('/api/geocode', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });

    if (!resp.ok) {
      const data = (await resp.json().catch(() => null)) as unknown;
      const message =
        typeof data === 'object' && data !== null && 'error' in data
          ? String((data as { error?: unknown }).error ?? 'Errore geocoding')
          : 'Errore geocoding';
      setError(message);
      return;
    }

    const data = (await resp.json()) as { lat: number; lng: number };
    setForm((f) => ({ ...f, lat: String(data.lat), lng: String(data.lng) }));
  };

  return (
    <div className="min-h-screen bg-slate-50 p-6">
      <div className="max-w-7xl mx-auto grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-6">
          <div className="flex items-center justify-between gap-4 mb-6">
            <div>
              <h1 className="text-2xl font-black text-slate-900">Rubrica Clienti</h1>
              <p className="text-sm text-slate-500">Crea e gestisci la base clienti per ordini e mappa.</p>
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
            placeholder="Cerca per nome, P.IVA o categoria..."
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
                <div className="p-4 text-sm text-slate-500">Nessun cliente trovato.</div>
              ) : (
                filtered.map((c) => (
                  <div key={c.id} className="p-4 flex items-start justify-between gap-4">
                    <button onClick={() => onEdit(c)} className="text-left flex-1">
                      <div className="font-bold text-slate-900">{c.ragione_sociale}</div>
                      <div className="text-xs text-slate-500">
                        {c.p_iva} • {c.categoria} • {c.primo_ordine_effettuato ? 'Attivo' : 'Primo ordine'}
                      </div>
                      <div className="text-xs text-slate-400 mt-1">
                        Frequenza: {c.frequenza_ordine ?? 'SPORADICO'}
                        {c.sconto_personalizzato != null ? ` • Sconto cliente ${c.sconto_personalizzato}%` : ''}
                      </div>
                      {(c.indirizzo || c.citta || c.cap) && (
                        <div className="text-xs text-slate-400 mt-1">
                          {[c.indirizzo, c.cap, c.citta].filter(Boolean).join(', ')}
                        </div>
                      )}
                    </button>
                    <button
                      onClick={() => onDelete(c.id)}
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
            <h2 className="text-xl font-black text-slate-900">{form.id ? 'Modifica Cliente' : 'Nuovo Cliente'}</h2>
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
                Ragione Sociale
              </label>
              <input
                className="w-full px-4 py-3 rounded-xl border border-slate-200"
                value={form.ragione_sociale}
                onChange={(e) => setForm((f) => ({ ...f, ragione_sociale: e.target.value }))}
              />
            </div>

            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-400 mb-2">P.IVA</label>
              <input
                className="w-full px-4 py-3 rounded-xl border border-slate-200"
                value={form.p_iva}
                onChange={(e) => setForm((f) => ({ ...f, p_iva: e.target.value }))}
              />
            </div>

            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-400 mb-2">Categoria</label>
              <select
                className="w-full px-4 py-3 rounded-xl border border-slate-200 bg-white"
                value={form.categoria}
                onChange={(e) => setForm((f) => ({ ...f, categoria: e.target.value as Cliente['categoria'] }))}
              >
                <option value="NEGOZIO">NEGOZIO</option>
                <option value="RISTORANTE">RISTORANTE</option>
                <option value="GROSSISTA">GROSSISTA</option>
              </select>
            </div>

            <div className="md:col-span-2">
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-400 mb-2">Indirizzo</label>
              <input
                className="w-full px-4 py-3 rounded-xl border border-slate-200"
                value={form.indirizzo}
                onChange={(e) => setForm((f) => ({ ...f, indirizzo: e.target.value }))}
              />
            </div>

            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-400 mb-2">CAP</label>
              <input
                className="w-full px-4 py-3 rounded-xl border border-slate-200"
                value={form.cap}
                onChange={(e) => setForm((f) => ({ ...f, cap: e.target.value }))}
              />
            </div>

            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-400 mb-2">Città</label>
              <input
                className="w-full px-4 py-3 rounded-xl border border-slate-200"
                value={form.citta}
                onChange={(e) => setForm((f) => ({ ...f, citta: e.target.value }))}
              />
            </div>

            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-400 mb-2">Profilo Cliente</label>
              <select
                className="w-full px-4 py-3 rounded-xl border border-slate-200 bg-white"
                value={form.frequenza_ordine}
                onChange={(e) =>
                  setForm((f) => ({
                    ...f,
                    frequenza_ordine: e.target.value as 'CONTINUATIVO' | 'UNICO' | 'SPORADICO',
                  }))
                }
              >
                <option value="CONTINUATIVO">Ricorrente</option>
                <option value="SPORADICO">Occasionale</option>
                <option value="UNICO">Una tantum</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-400 mb-2">
                Sconto Cliente (%)
              </label>
              <input
                className="w-full px-4 py-3 rounded-xl border border-slate-200"
                placeholder="Es. 12"
                value={form.sconto_personalizzato}
                onChange={(e) => setForm((f) => ({ ...f, sconto_personalizzato: e.target.value }))}
              />
            </div>

            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-400 mb-2">Email</label>
              <input
                className="w-full px-4 py-3 rounded-xl border border-slate-200"
                value={form.email}
                onChange={(e) => setForm((f) => ({ ...f, email: e.target.value }))}
              />
            </div>

            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-400 mb-2">Cellulare</label>
              <input
                className="w-full px-4 py-3 rounded-xl border border-slate-200"
                value={form.cellulare}
                onChange={(e) => setForm((f) => ({ ...f, cellulare: e.target.value }))}
              />
            </div>

            <div className="md:col-span-2">
              <label className="flex items-center gap-3 text-sm font-semibold text-slate-700">
                <input
                  type="checkbox"
                  checked={form.invia_copia_ordine}
                  onChange={(e) => setForm((f) => ({ ...f, invia_copia_ordine: e.target.checked }))}
                  className="h-5 w-5"
                />
                Invia copia ordine via email (default)
              </label>
            </div>

            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-400 mb-2">Lat</label>
              <input
                className="w-full px-4 py-3 rounded-xl border border-slate-200"
                value={form.lat}
                onChange={(e) => setForm((f) => ({ ...f, lat: e.target.value }))}
              />
            </div>

            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-400 mb-2">Lng</label>
              <input
                className="w-full px-4 py-3 rounded-xl border border-slate-200"
                value={form.lng}
                onChange={(e) => setForm((f) => ({ ...f, lng: e.target.value }))}
              />
            </div>

            <div className="md:col-span-2 flex items-center justify-between gap-4 mt-2">
              <label className="flex items-center gap-3 text-sm font-semibold text-slate-700">
                <input
                  type="checkbox"
                  checked={form.primo_ordine_effettuato}
                  onChange={(e) => setForm((f) => ({ ...f, primo_ordine_effettuato: e.target.checked }))}
                  className="h-5 w-5"
                />
                Primo ordine effettuato
              </label>

              <button
                onClick={onGeocode}
                className="px-5 py-3 rounded-xl bg-slate-900 text-white font-black uppercase tracking-widest text-xs hover:bg-slate-700"
              >
                Calcola Lat/Lng
              </button>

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
