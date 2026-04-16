'use client';

import { useEffect, useMemo, useState } from 'react';
import { supabase } from '@/lib/supabase';
import type { Cliente, Ordine, OrdineDettaglio, Prodotto } from '@/types/database';

type OrdineRow = Ordine & { clienti: Cliente };
type DettaglioRow = OrdineDettaglio & { prodotti: Prodotto };

export const dynamic = 'force-dynamic';

const IN_CORSO_STATI: Ordine['stato'][] = ['IN_PREPARAZIONE', 'PRESO_IN_CARICO', 'PREPARATO'];
const PROCESSATI_STATI: Ordine['stato'][] = ['SPEDITO', 'CONSEGNATO'];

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

export default function AdminOrdiniPage() {
  const [loading, setLoading] = useState(true);
  const [ordini, setOrdini] = useState<OrdineRow[]>([]);
  const [tab, setTab] = useState<'IN_CORSO' | 'PROCESSATI'>('IN_CORSO');
  const [query, setQuery] = useState('');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [detailsLoading, setDetailsLoading] = useState(false);
  const [dettagli, setDettagli] = useState<DettaglioRow[]>([]);

  const refreshOrders = async () => {
    setLoading(true);
    const { data, error } = await supabase
      .from('ordini')
      .select('*, clienti(*)')
      .order('data_ordine', { ascending: false })
      .limit(300);
    if (error) {
      alert(`Errore lettura ordini: ${error.message}`);
      setOrdini([]);
      setLoading(false);
      return;
    }
    setOrdini((data as unknown as OrdineRow[]) ?? []);
    setLoading(false);
  };

  const loadDetails = async (ordineId: string) => {
    setSelectedId(ordineId);
    setDetailsLoading(true);
    const { data, error } = await supabase
      .from('ordine_dettagli')
      .select('*, prodotti(*)')
      .eq('ordine_id', ordineId);
    if (error) {
      alert(`Errore lettura dettagli ordine: ${error.message}`);
      setDettagli([]);
      setDetailsLoading(false);
      return;
    }
    setDettagli((data as unknown as DettaglioRow[]) ?? []);
    setDetailsLoading(false);
  };

  useEffect(() => {
    refreshOrders();
  }, []);

  const selected = useMemo(() => (selectedId ? ordini.find((o) => o.id === selectedId) ?? null : null), [ordini, selectedId]);

  const statoBadge = (stato: Ordine['stato']) => {
    if (stato === 'IN_PREPARAZIONE') return 'bg-yellow-100 text-yellow-800';
    if (stato === 'PRESO_IN_CARICO') return 'bg-blue-100 text-blue-800';
    if (stato === 'PREPARATO') return 'bg-purple-100 text-purple-800';
    if (stato === 'SPEDITO') return 'bg-slate-200 text-slate-900';
    if (stato === 'CONSEGNATO') return 'bg-green-100 text-green-800';
    return 'bg-slate-100 text-slate-700';
  };

  const q = query.trim().toLowerCase();

  const filtered = useMemo(() => {
    const stati = tab === 'IN_CORSO' ? IN_CORSO_STATI : PROCESSATI_STATI;
    return ordini
      .filter((o) => stati.includes(o.stato))
      .filter((o) => {
        if (!q) return true;
        return (
          o.id.toLowerCase().includes(q) ||
          o.clienti.ragione_sociale.toLowerCase().includes(q) ||
          o.clienti.p_iva.toLowerCase().includes(q) ||
          (o.corriere ?? '').toLowerCase().includes(q) ||
          (o.tracking ?? '').toLowerCase().includes(q)
        );
      });
  }, [ordini, q, tab]);

  const totalFiltered = useMemo(
    () => filtered.reduce((acc, o) => acc + Number(o.totale_finale ?? o.totale_netto), 0),
    [filtered],
  );

  const handleExport = () => {
    const headers = ['data_ordine', 'ordine_id', 'cliente', 'p_iva', 'stato', 'totale', 'corriere', 'tracking'];
    const lines = filtered.map((o) => {
      const date = new Date(o.data_ordine).toLocaleString('it-IT');
      const cliente = o.clienti.ragione_sociale.replaceAll('"', '""');
      const piva = (o.clienti.p_iva ?? '').replaceAll('"', '""');
      const totale = Number(o.totale_finale ?? o.totale_netto).toFixed(2);
      const corriere = (o.corriere ?? '').replaceAll('"', '""');
      const tracking = (o.tracking ?? '').replaceAll('"', '""');
      return `"${date}","${o.id}","${cliente}","${piva}","${o.stato}","${totale}","${corriere}","${tracking}"`;
    });
    const filename = `ordini_${tab.toLowerCase()}_${new Date().toISOString().slice(0, 10)}.csv`;
    downloadCsv(filename, [headers.join(','), ...lines].join('\n'));
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
        <h1 className="text-3xl font-black text-slate-900 uppercase tracking-tight">Ordini</h1>
        <div className="flex items-center gap-2">
          <button
            onClick={handleExport}
            className="px-3 py-2 text-xs font-bold uppercase tracking-wider bg-white border border-slate-200 rounded-lg hover:bg-slate-50"
          >
            Export CSV
          </button>
          <button
            onClick={refreshOrders}
            className="px-3 py-2 text-xs font-bold uppercase tracking-wider bg-white border border-slate-200 rounded-lg hover:bg-slate-50"
          >
            Aggiorna
          </button>
        </div>
      </div>

      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex items-center gap-2">
          <button
            onClick={() => setTab('IN_CORSO')}
            className={[
              'px-4 py-2 rounded-xl text-sm font-black uppercase tracking-widest border transition-colors',
              tab === 'IN_CORSO'
                ? 'bg-blue-600 text-white border-blue-600'
                : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50',
            ].join(' ')}
          >
            In corso
          </button>
          <button
            onClick={() => setTab('PROCESSATI')}
            className={[
              'px-4 py-2 rounded-xl text-sm font-black uppercase tracking-widest border transition-colors',
              tab === 'PROCESSATI'
                ? 'bg-green-600 text-white border-green-600'
                : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50',
            ].join(' ')}
          >
            Processati
          </button>
        </div>

        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Cerca per cliente, P.IVA, ID, corriere, tracking..."
          className="w-full lg:w-[28rem] px-4 py-3 text-sm bg-white border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500"
        />
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <div className="bg-white border border-slate-200 rounded-3xl p-6">
          <div className="text-slate-500 text-sm font-bold uppercase mb-2">Ordini (vista)</div>
          <div className="text-3xl font-black text-slate-900">{filtered.length.toLocaleString('it-IT')}</div>
        </div>
        <div className="bg-white border border-slate-200 rounded-3xl p-6">
          <div className="text-slate-500 text-sm font-bold uppercase mb-2">Totale (vista)</div>
          <div className="text-3xl font-black text-slate-900">
            €{Number(totalFiltered).toFixed(2)}
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-3xl p-6">
          <div className="text-slate-500 text-sm font-bold uppercase mb-2">Scontrino medio</div>
          <div className="text-3xl font-black text-slate-900">
            €{(filtered.length ? totalFiltered / filtered.length : 0).toFixed(2)}
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-[1fr_420px] gap-6">
        <div className="space-y-3">
          {loading ? <div className="text-sm text-slate-500">Caricamento ordini...</div> : null}

          {filtered.map((o) => (
            <button
              key={o.id}
              onClick={() => loadDetails(o.id)}
              className={[
                'w-full text-left bg-white border rounded-2xl p-5 transition-all',
                selectedId === o.id ? 'border-blue-600 shadow-sm' : 'border-slate-200 hover:border-slate-300',
              ].join(' ')}
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <div className="text-lg font-black text-slate-900">{o.clienti.ragione_sociale}</div>
                  <div className="text-xs text-slate-500 mt-1">
                    #{o.id.slice(0, 8)} • {new Date(o.data_ordine).toLocaleString()}
                  </div>
                  {o.corriere || o.tracking ? (
                    <div className="text-xs text-slate-500 mt-1">
                      Corriere: {o.corriere ?? '-'} • Tracking: {o.tracking ?? '-'}
                    </div>
                  ) : null}
                </div>
                <div className="text-right flex flex-col items-end gap-2">
                  <div className={['px-2.5 py-1 rounded-lg text-[10px] font-black uppercase tracking-widest', statoBadge(o.stato)].join(' ')}>
                    {o.stato}
                  </div>
                  <div className="text-sm font-black text-slate-900">€{Number(o.totale_finale ?? o.totale_netto).toFixed(2)}</div>
                </div>
              </div>
            </button>
          ))}

          {!loading && !filtered.length ? (
            <div className="text-sm text-slate-500 bg-slate-50 border border-slate-200 rounded-2xl p-6">Nessun ordine trovato.</div>
          ) : null}
        </div>

        <div className="bg-slate-50 border border-slate-200 rounded-2xl p-5 h-fit">
          <div className="flex items-center justify-between gap-2">
            <div className="text-sm font-black uppercase tracking-widest text-slate-700">Dettaglio</div>
            {selectedId ? (
              <button onClick={() => setSelectedId(null)} className="text-xs font-bold uppercase tracking-wider text-slate-500 hover:text-slate-700">
                Chiudi
              </button>
            ) : null}
          </div>

          {!selected ? (
            <div className="text-sm text-slate-500 mt-4">Seleziona un ordine per vedere i dettagli.</div>
          ) : (
            <div className="mt-4 space-y-4">
              <div className="bg-white border border-slate-200 rounded-2xl p-4">
                <div className="text-lg font-black text-slate-900">{selected.clienti.ragione_sociale}</div>
                <div className="text-xs text-slate-500 mt-1">Ordine #{selected.id}</div>
                <div className="text-xs text-slate-500 mt-1">Data: {new Date(selected.data_ordine).toLocaleString()}</div>
                <div className="text-xs text-slate-500 mt-1">Stato: {selected.stato}</div>
                <div className="text-xs text-slate-500 mt-1">Corriere: {selected.corriere ?? '-'}</div>
                <div className="text-xs text-slate-500 mt-1">Tracking: {selected.tracking ?? '-'}</div>
                <div className="text-xs text-slate-500 mt-1">
                  Spedizione:{' '}
                  {selected.data_spedizione || selected.spedito_il ? new Date(selected.data_spedizione ?? selected.spedito_il ?? '').toLocaleString() : '-'}
                </div>
              </div>

              <div className="bg-white border border-slate-200 rounded-2xl p-4">
                <div className="text-sm font-black uppercase tracking-widest text-slate-700 mb-3">Righe</div>
                {detailsLoading ? <div className="text-sm text-slate-500">Caricamento righe...</div> : null}
                {!detailsLoading && !dettagli.length ? (
                  <div className="text-sm text-slate-500">Nessuna riga trovata.</div>
                ) : (
                  <div className="space-y-2">
                    {dettagli.map((d) => {
                      const prezzo = Number(d.prezzo_applicato);
                      const sconto = Number(d.sconto_linea ?? 0);
                      const totale = prezzo * Number(d.quantita) * (1 - sconto / 100);
                      return (
                        <div key={d.id} className="border border-slate-200 rounded-xl p-3">
                          <div className="text-sm font-bold text-slate-900">{d.prodotti.nome_prodotto}</div>
                          <div className="text-xs text-slate-500 mt-1">
                            Formato: {d.prodotti.formato} • Cartoni: {d.cartoni ?? '-'} • Unità: {d.quantita}
                          </div>
                          <div className="text-xs text-slate-500 mt-1">
                            Prezzo: €{prezzo.toFixed(2)} • Sconto: {sconto.toFixed(2)}% • Totale: €{totale.toFixed(2)}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              <div className="bg-white border border-slate-200 rounded-2xl p-4">
                <div className="flex justify-between text-sm text-slate-600">
                  <span>Imponibile</span>
                  <span>€{Number(selected.totale_netto).toFixed(2)}</span>
                </div>
                <div className="flex justify-between text-sm text-slate-600 mt-2">
                  <span>IVA</span>
                  <span>€{Number(selected.totale_iva ?? 0).toFixed(2)}</span>
                </div>
                <div className="flex justify-between text-lg font-black text-slate-900 mt-2">
                  <span>Totale</span>
                  <span>€{Number(selected.totale_finale ?? selected.totale_netto).toFixed(2)}</span>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
