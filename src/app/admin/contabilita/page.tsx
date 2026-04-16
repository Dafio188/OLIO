'use client';

import { useEffect, useMemo, useState } from 'react';
import { supabase } from '@/lib/supabase';

export const dynamic = 'force-dynamic';

type OrdineLite = {
  id: string;
  data_ordine: string;
  totale_netto: number;
  totale_finale: number | null;
  stato: string;
  clienti?: { ragione_sociale: string } | Array<{ ragione_sociale: string }> | null;
};

type Point = {
  label: string;
  value: number;
  count: number;
};

function formatEuro(value: number) {
  return value.toLocaleString('it-IT', { style: 'currency', currency: 'EUR' });
}

function startOfDay(d: Date) {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate());
}

function startOfWeek(d: Date) {
  const day = d.getDay();
  const diff = (day + 6) % 7;
  const base = startOfDay(d);
  base.setDate(base.getDate() - diff);
  return base;
}

function startOfMonth(d: Date) {
  return new Date(d.getFullYear(), d.getMonth(), 1);
}

function isoDateKey(d: Date) {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

function monthKey(d: Date) {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}`;
}

function BarChart({ data }: { data: Point[] }) {
  const max = Math.max(1, ...data.map((d) => d.value));
  return (
    <div className="space-y-3">
      {data.map((d) => {
        const pct = Math.round((d.value / max) * 100);
        return (
          <div key={d.label} className="grid grid-cols-[120px_1fr_120px] gap-3 items-center">
            <div className="text-xs font-bold uppercase tracking-wider text-slate-500">{d.label}</div>
            <div className="h-3 bg-slate-200 rounded-full overflow-hidden">
              <div className="h-3 bg-blue-600 rounded-full" style={{ width: `${pct}%` }} />
            </div>
            <div className="text-right text-xs font-black text-slate-900">{formatEuro(d.value)}</div>
          </div>
        );
      })}
    </div>
  );
}

function downloadCsv(filename: string, csv: string) {
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

function toDateInputValue(d: Date) {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

function getClienteName(raw: OrdineLite['clienti']) {
  if (!raw) return '';
  if (Array.isArray(raw)) return raw[0]?.ragione_sociale ?? '';
  return raw.ragione_sociale ?? '';
}

export default function AdminContabilitaPage() {
  const [loading, setLoading] = useState(true);
  const [rows, setRows] = useState<OrdineLite[]>([]);
  const [mode, setMode] = useState<'SETTIMANALE' | 'MENSILE'>('SETTIMANALE');
  const [statoMode, setStatoMode] = useState<'SPEDITO_E_CONSEGNATO' | 'SOLO_CONSEGNATO'>('SPEDITO_E_CONSEGNATO');
  const [rangeMode, setRangeMode] = useState<'7G' | '30G' | '90G' | '365G' | 'CUSTOM'>('30G');
  const [fromDate, setFromDate] = useState(() => toDateInputValue(new Date(Date.now() - 29 * 24 * 60 * 60 * 1000)));
  const [toDate, setToDate] = useState(() => toDateInputValue(new Date()));

  useEffect(() => {
    (async () => {
      setLoading(true);
      const { data, error } = await supabase
        .from('ordini')
        .select('id, data_ordine, totale_netto, totale_finale, stato, clienti(ragione_sociale)')
        .order('data_ordine', { ascending: false })
        .limit(1500);
      if (error) {
        alert(`Errore lettura ordini: ${error.message}`);
        setRows([]);
        setLoading(false);
        return;
      }
      setRows((data as OrdineLite[]) ?? []);
      setLoading(false);
    })();
  }, []);

  const dateWindow = useMemo(() => {
    const today = new Date();
    const end = startOfDay(today);
    end.setDate(end.getDate() + 1);

    if (rangeMode === 'CUSTOM') {
      const from = new Date(`${fromDate}T00:00:00`);
      const to = new Date(`${toDate}T00:00:00`);
      const toPlus = startOfDay(to);
      toPlus.setDate(toPlus.getDate() + 1);
      return { from, toExclusive: toPlus };
    }

    const days = rangeMode === '7G' ? 7 : rangeMode === '30G' ? 30 : rangeMode === '90G' ? 90 : 365;
    const from = startOfDay(new Date(Date.now() - (days - 1) * 24 * 60 * 60 * 1000));
    return { from, toExclusive: end };
  }, [fromDate, rangeMode, toDate]);

  const completed = useMemo(() => {
    const allowed = statoMode === 'SOLO_CONSEGNATO' ? new Set(['CONSEGNATO']) : new Set(['SPEDITO', 'CONSEGNATO']);
    return rows.filter((r) => {
      if (!allowed.has(r.stato)) return false;
      const d = new Date(r.data_ordine);
      return d >= dateWindow.from && d < dateWindow.toExclusive;
    });
  }, [dateWindow.from, dateWindow.toExclusive, rows, statoMode]);

  const totalValue = useMemo(
    () => completed.reduce((acc, r) => acc + Number(r.totale_finale ?? r.totale_netto), 0),
    [completed],
  );
  const totalCount = completed.length;
  const avg = totalCount ? totalValue / totalCount : 0;

  const weekly = useMemo(() => {
    const now = new Date();
    const map = new Map<string, Point>();
    for (let i = 7; i >= 0; i -= 1) {
      const d = new Date(now);
      d.setDate(d.getDate() - i * 7);
      const s = startOfWeek(d);
      const key = isoDateKey(s);
      map.set(key, { label: `${s.getDate()}/${s.getMonth() + 1}`, value: 0, count: 0 });
    }

    completed.forEach((r) => {
      const d = new Date(r.data_ordine);
      const s = startOfWeek(d);
      const key = isoDateKey(s);
      const p = map.get(key);
      if (!p) return;
      p.value += Number(r.totale_finale ?? r.totale_netto);
      p.count += 1;
    });

    return Array.from(map.entries())
      .sort((a, b) => (a[0] < b[0] ? -1 : 1))
      .map(([, v]) => v);
  }, [completed]);

  const monthly = useMemo(() => {
    const now = new Date();
    const map = new Map<string, Point>();
    for (let i = 11; i >= 0; i -= 1) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
      const key = monthKey(d);
      map.set(key, { label: `${d.getMonth() + 1}/${d.getFullYear()}`, value: 0, count: 0 });
    }

    completed.forEach((r) => {
      const d = new Date(r.data_ordine);
      const m = startOfMonth(d);
      const key = monthKey(m);
      const p = map.get(key);
      if (!p) return;
      p.value += Number(r.totale_finale ?? r.totale_netto);
      p.count += 1;
    });

    return Array.from(map.entries())
      .sort((a, b) => (a[0] < b[0] ? -1 : 1))
      .map(([, v]) => v);
  }, [completed]);

  const data = mode === 'SETTIMANALE' ? weekly : monthly;
  const lastPeriod = data[data.length - 1];
  const lastLabel = lastPeriod?.label ?? '-';
  const lastValue = lastPeriod?.value ?? 0;
  const lastCount = lastPeriod?.count ?? 0;

  const topClienti = useMemo(() => {
    const map = new Map<string, { name: string; value: number; count: number }>();
    completed.forEach((r) => {
      const name = getClienteName(r.clienti) || 'Senza cliente';
      const item = map.get(name) ?? { name, value: 0, count: 0 };
      item.value += Number(r.totale_finale ?? r.totale_netto);
      item.count += 1;
      map.set(name, item);
    });
    return Array.from(map.values())
      .sort((a, b) => b.value - a.value)
      .slice(0, 10);
  }, [completed]);

  const handleExport = () => {
    const headers = ['data_ordine', 'ordine_id', 'cliente', 'stato', 'totale'];
    const lines = completed.map((r) => {
      const date = new Date(r.data_ordine).toLocaleString('it-IT');
      const cliente = getClienteName(r.clienti).replaceAll('"', '""');
      const totale = Number(r.totale_finale ?? r.totale_netto).toFixed(2);
      return `"${date}","${r.id}","${cliente}","${r.stato}","${totale}"`;
    });
    downloadCsv(`contabilita_${rangeMode.toLowerCase()}_${mode.toLowerCase()}.csv`, [headers.join(','), ...lines].join('\n'));
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
        <h1 className="text-3xl font-black text-slate-900 uppercase tracking-tight">Contabilità</h1>
        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={handleExport}
            className="px-3 py-2 text-xs font-bold uppercase tracking-wider bg-white border border-slate-200 rounded-lg hover:bg-slate-50"
          >
            Export CSV
          </button>
          <button
            onClick={() => setMode('SETTIMANALE')}
            className={[
              'px-4 py-2 rounded-xl text-sm font-black uppercase tracking-widest border transition-colors',
              mode === 'SETTIMANALE'
                ? 'bg-slate-900 text-white border-slate-900'
                : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50',
            ].join(' ')}
          >
            Settimanale
          </button>
          <button
            onClick={() => setMode('MENSILE')}
            className={[
              'px-4 py-2 rounded-xl text-sm font-black uppercase tracking-widest border transition-colors',
              mode === 'MENSILE'
                ? 'bg-slate-900 text-white border-slate-900'
                : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50',
            ].join(' ')}
          >
            Mensile
          </button>
        </div>
      </div>

      <div className="bg-white border border-slate-200 rounded-3xl p-6">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="space-y-1">
            <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400">Periodo</div>
            <div className="flex flex-wrap items-center gap-2">
              {(['7G', '30G', '90G', '365G', 'CUSTOM'] as const).map((v) => (
                <button
                  key={v}
                  onClick={() => setRangeMode(v)}
                  className={[
                    'px-3 py-2 rounded-xl text-xs font-black uppercase tracking-widest border transition-colors',
                    rangeMode === v
                      ? 'bg-blue-600 text-white border-blue-600'
                      : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50',
                  ].join(' ')}
                >
                  {v === 'CUSTOM' ? 'Custom' : v}
                </button>
              ))}
            </div>
            {rangeMode === 'CUSTOM' ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 mt-2">
                <input
                  type="date"
                  value={fromDate}
                  onChange={(e) => setFromDate(e.target.value)}
                  className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
                <input
                  type="date"
                  value={toDate}
                  onChange={(e) => setToDate(e.target.value)}
                  className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>
            ) : null}
          </div>

          <div className="space-y-1">
            <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400">Stato (contabile)</div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                onClick={() => setStatoMode('SPEDITO_E_CONSEGNATO')}
                className={[
                  'px-3 py-2 rounded-xl text-xs font-black uppercase tracking-widest border transition-colors',
                  statoMode === 'SPEDITO_E_CONSEGNATO'
                    ? 'bg-slate-900 text-white border-slate-900'
                    : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50',
                ].join(' ')}
              >
                Spediti+Consegnati
              </button>
              <button
                onClick={() => setStatoMode('SOLO_CONSEGNATO')}
                className={[
                  'px-3 py-2 rounded-xl text-xs font-black uppercase tracking-widest border transition-colors',
                  statoMode === 'SOLO_CONSEGNATO'
                    ? 'bg-slate-900 text-white border-slate-900'
                    : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50',
                ].join(' ')}
              >
                Solo Consegnati
              </button>
            </div>
          </div>

          <div className="space-y-1">
            <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400">Info</div>
            <div className="text-sm text-slate-600">
              Range: {toDateInputValue(dateWindow.from)} → {toDateInputValue(new Date(dateWindow.toExclusive.getTime() - 1))}
            </div>
            <div className="text-sm text-slate-600">Dataset: {completed.length.toLocaleString('it-IT')} ordini</div>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <div className="bg-white border border-slate-200 rounded-3xl p-6">
          <div className="text-slate-500 text-sm font-bold uppercase mb-2">
            Fatturato ({statoMode === 'SOLO_CONSEGNATO' ? 'consegnati' : 'spediti+consegnati'})
          </div>
          <div className="text-3xl font-black text-slate-900">{formatEuro(totalValue)}</div>
        </div>
        <div className="bg-white border border-slate-200 rounded-3xl p-6">
          <div className="text-slate-500 text-sm font-bold uppercase mb-2">N. Ordini</div>
          <div className="text-3xl font-black text-slate-900">{totalCount.toLocaleString('it-IT')}</div>
        </div>
        <div className="bg-white border border-slate-200 rounded-3xl p-6">
          <div className="text-slate-500 text-sm font-bold uppercase mb-2">Scontrino medio</div>
          <div className="text-3xl font-black text-slate-900">{formatEuro(avg)}</div>
        </div>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-[1fr_360px] gap-6">
        <div className="bg-white border border-slate-200 rounded-3xl p-6">
        <div className="flex flex-col gap-2 md:flex-row md:items-end md:justify-between">
          <div>
            <div className="text-sm font-black uppercase tracking-widest text-slate-700">Andamento {mode.toLowerCase()}</div>
            <div className="text-xs text-slate-500 mt-1">
              Ultimo periodo ({lastLabel}): {formatEuro(lastValue)} • {lastCount} ordini
            </div>
          </div>
          {loading ? <div className="text-sm text-slate-500">Caricamento...</div> : null}
        </div>

        <div className="mt-6">
          <BarChart data={data} />
        </div>
      </div>

        <div className="bg-white border border-slate-200 rounded-3xl p-6 h-fit">
          <div className="text-sm font-black uppercase tracking-widest text-slate-700">Top clienti</div>
          <div className="text-xs text-slate-500 mt-1">Per valore nel periodo</div>
          <div className="mt-4 space-y-2">
            {topClienti.map((c) => (
              <div key={c.name} className="flex items-start justify-between gap-3 border border-slate-200 rounded-2xl p-3">
                <div>
                  <div className="text-sm font-bold text-slate-900">{c.name}</div>
                  <div className="text-xs text-slate-500 mt-1">{c.count} ordini</div>
                </div>
                <div className="text-sm font-black text-slate-900">{formatEuro(c.value)}</div>
              </div>
            ))}
            {!topClienti.length ? <div className="text-sm text-slate-500">Nessun dato nel periodo.</div> : null}
          </div>
        </div>
      </div>
    </div>
  );
}
