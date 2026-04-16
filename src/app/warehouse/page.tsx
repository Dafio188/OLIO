'use client';

import { useState, useEffect } from 'react';
import { supabase } from '@/lib/supabase';
import { Ordine, Cliente, OrdineDettaglio, Prodotto, Profile } from '@/types/database';
import { jsPDF } from 'jspdf';

export default function WarehousePage() {
  const [ordini, setOrdini] = useState<(Ordine & { clienti: Cliente })[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedOrder, setSelectedOrder] = useState<string | null>(null);
  const [dettagli, setDettagli] = useState<(OrdineDettaglio & { prodotti: Prodotto })[]>([]);
  const [spunta, setSpunta] = useState<Record<string, boolean>>({});
  const [profile, setProfile] = useState<Profile | null>(null);
  const [profileId, setProfileId] = useState<string | null>(null);
  const [storicoQuery, setStoricoQuery] = useState('');
  const [shipCorriere, setShipCorriere] = useState('');
  const [shipTracking, setShipTracking] = useState('');
  const [shipDate, setShipDate] = useState('');

  const toDateTimeLocalValue = (iso: string) => {
    const d = new Date(iso);
    const pad = (n: number) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
  };

  useEffect(() => {
    (async () => {
      const {
        data: { session },
      } = await supabase.auth.getSession();
      if (session) {
        const { data } = await supabase
          .from('profili')
          .select('*')
          .eq('user_id', session.user.id)
          .maybeSingle();
        if (data) {
          setProfile(data as Profile);
          setProfileId((data as Profile).id);
        }
      }
      await fetchOrders();
    })();
  }, []);

  async function fetchOrders() {
    const { data } = await supabase
      .from('ordini')
      .select('*, clienti(*)')
      .order('data_ordine', { ascending: false });
    
    if (data) setOrdini(data as unknown as (Ordine & { clienti: Cliente })[]);
    setLoading(false);
  }

  async function fetchOrderDetails(orderId: string, ordineOverride?: (Ordine & { clienti: Cliente }) | null) {
    setSelectedOrder(orderId);
    const ordine = ordineOverride ?? ordini.find((o) => o.id === orderId) ?? null;
    setShipCorriere(ordine?.corriere ?? '');
    setShipTracking(ordine?.tracking ?? '');
    const baseDate = ordine?.data_spedizione ?? ordine?.spedito_il ?? new Date().toISOString();
    setShipDate(toDateTimeLocalValue(baseDate));

    const { data, error } = await supabase
      .from('ordine_dettagli')
      .select('*, prodotti(*)')
      .eq('ordine_id', orderId);
    
    if (error) {
      alert(`Errore lettura dettagli ordine: ${error.message}`);
      return;
    }

    if (data) {
      const typed = data as unknown as (OrdineDettaglio & { prodotti: Prodotto })[];
      setDettagli(typed);
      const { data: sp, error: spError } = await supabase
        .from('ordine_spunta')
        .select('ordine_dettaglio_id')
        .in(
          'ordine_dettaglio_id',
          typed.map((d) => d.id),
        );
      if (spError) {
        alert(`Errore lettura spunta: ${spError.message}`);
        return;
      }
      const spuntati = new Set((sp ?? []).map((r: { ordine_dettaglio_id: string }) => r.ordine_dettaglio_id));
      const initialSpunta = typed.reduce<Record<string, boolean>>(
        (acc, d) => ({ ...acc, [d.id]: spuntati.has(d.id) }),
        {},
      );
      setSpunta(initialSpunta);
    }
  }

  const toggleSpunta = async (id: string) => {
    if (!profileId) return;
    const next = !spunta[id];
    setSpunta((prev) => ({ ...prev, [id]: next }));

    if (next) {
      const { error } = await supabase
        .from('ordine_spunta')
        .upsert({ ordine_dettaglio_id: id, spuntato_da: profileId });
      if (error) {
        alert(`Errore spunta: ${error.message}`);
        setSpunta((prev) => ({ ...prev, [id]: false }));
      }
    } else {
      const { error } = await supabase.from('ordine_spunta').delete().eq('ordine_dettaglio_id', id);
      if (error) {
        alert(`Errore rimozione spunta: ${error.message}`);
        setSpunta((prev) => ({ ...prev, [id]: true }));
      }
    }
  };

  const updateStato = async (ordineId: string, stato: Ordine['stato'], extra?: Record<string, unknown>) => {
    if (!profileId) return;
    const now = new Date().toISOString();
    const payload: Record<string, unknown> = { stato, ...(extra ?? {}) };

    if (stato === 'PRESO_IN_CARICO') {
      payload.preso_in_carico_da = profileId;
      payload.preso_in_carico_il = now;
    }
    if (stato === 'PREPARATO') {
      payload.preparato_da = profileId;
      payload.preparato_il = now;
    }
    if (stato === 'SPEDITO') {
      payload.spedito_da = profileId;
      payload.spedito_il = now;
    }

    const { error } = await supabase.from('ordini').update(payload).eq('id', ordineId);
    if (error) {
      alert(`Errore aggiornamento stato: ${error.message}`);
      return;
    }
    await fetchOrders();
  };

  const updateSpedizione = async (ordineId: string) => {
    if (!profileId) return;
    const corriere = shipCorriere.trim();
    if (!corriere) return alert('Inserisci il corriere.');
    const tracking = shipTracking.trim();
    const dataSpedizione = shipDate ? new Date(shipDate).toISOString() : null;

    const { error } = await supabase
      .from('ordini')
      .update({
        corriere,
        tracking: tracking ? tracking : null,
        data_spedizione: dataSpedizione,
      })
      .eq('id', ordineId);

    if (error) {
      alert(`Errore aggiornamento spedizione: ${error.message}`);
      return;
    }

    await fetchOrders();
  };

  const generatePDF = (ordine: Ordine & { clienti: Cliente }) => {
    const doc = new jsPDF();
    
    doc.setFontSize(22);
    doc.text('Oliveti Terra di Bari (OTB)', 20, 20);
    doc.setFontSize(12);
    doc.text('CONFERMA ORDINE / BOLLA DI CARICO', 20, 30);
    
    doc.setFontSize(10);
    doc.text(`Cliente: ${ordine.clienti.ragione_sociale}`, 20, 45);
    doc.text(`P.IVA: ${ordine.clienti.p_iva}`, 20, 50);
    doc.text(
      `Indirizzo: ${[ordine.clienti.indirizzo, ordine.clienti.cap, ordine.clienti.citta].filter(Boolean).join(', ')}`,
      20,
      55,
    );
    doc.text(`Data: ${new Date(ordine.data_ordine).toLocaleDateString()}`, 20, 60);
    let y = 65;
    const when = ordine.data_spedizione ?? ordine.spedito_il;
    if (ordine.corriere || ordine.tracking || when) {
      doc.text(`Corriere: ${ordine.corriere ?? '-'}`, 20, y);
      y += 5;
      doc.text(`Tracking: ${ordine.tracking ?? '-'}`, 20, y);
      y += 5;
      doc.text(`Spedizione: ${when ? new Date(when).toLocaleString() : '-'}`, 20, y);
      y += 5;
    }

    const tableTop = y + 5;
    doc.line(20, tableTop, 190, tableTop);
    doc.text('Prodotto', 25, tableTop + 5);
    doc.text('Cartoni', 120, tableTop + 5);
    doc.text('Prezzo', 140, tableTop + 5);
    doc.text('Totale', 170, tableTop + 5);
    doc.line(20, tableTop + 8, 190, tableTop + 8);

    y = tableTop + 15;
    dettagli.forEach(d => {
      doc.text(d.prodotti.nome_prodotto, 25, y);
      doc.text(String(d.cartoni ?? ''), 120, y);
      doc.text(`€${d.prezzo_applicato.toFixed(2)}`, 140, y);
      doc.text(`€${(d.prezzo_applicato * d.quantita * (1 - d.sconto_linea/100)).toFixed(2)}`, 170, y);
      y += 10;
    });

    doc.line(20, y, 190, y);
    doc.setFontSize(14);
    const iva = ordine.totale_iva ?? 0;
    const totale = ordine.totale_finale ?? ordine.totale_netto;
    doc.text(`IMPONIBILE: €${ordine.totale_netto.toFixed(2)}`, 125, y + 12);
    doc.text(`IVA: €${Number(iva).toFixed(2)}`, 125, y + 20);
    doc.text(`TOTALE: €${Number(totale).toFixed(2)}`, 125, y + 28);
    
    doc.save(`ordine_${ordine.id.slice(0,8)}.pdf`);
  };

  const handleShip = async (ordine: Ordine & { clienti: Cliente }) => {
    const allChecked = dettagli.every(d => spunta[d.id]);
    if (!allChecked) return alert('Devi spuntare tutti i prodotti prima di spedire!');
    const corriere = shipCorriere.trim();
    if (!corriere) return alert('Inserisci il corriere prima di spedire.');
    const tracking = shipTracking.trim();
    const dataSpedizione = shipDate ? new Date(shipDate).toISOString() : new Date().toISOString();

    await updateStato(ordine.id, 'SPEDITO', {
      corriere,
      tracking: tracking ? tracking : null,
      data_spedizione: dataSpedizione,
    });
    generatePDF({ ...ordine, corriere, tracking: tracking ? tracking : null, data_spedizione: dataSpedizione });
    alert('Ordine spedito e PDF generato!');
    await fetchOrders();
    await fetchOrderDetails(ordine.id, { ...ordine, corriere, tracking: tracking ? tracking : null, data_spedizione: dataSpedizione });
  };

  if (loading) return <div className="p-10 text-center">Caricamento ordini...</div>;

  const selected = selectedOrder ? ordini.find((o) => o.id === selectedOrder) ?? null : null;
  const storicoOrders = ordini.filter((o) => o.stato === 'SPEDITO' || o.stato === 'CONSEGNATO');
  const storicoFiltered = storicoOrders.filter((o) => {
    const q = storicoQuery.trim().toLowerCase();
    if (!q) return true;
    return (
      o.id.toLowerCase().includes(q) ||
      o.clienti.ragione_sociale.toLowerCase().includes(q) ||
      o.clienti.p_iva.toLowerCase().includes(q) ||
      (o.corriere ?? '').toLowerCase().includes(q) ||
      (o.tracking ?? '').toLowerCase().includes(q)
    );
  });

  return (
    <div className="space-y-8">
      <h1 className="text-3xl font-black text-slate-900 uppercase tracking-tight">Magazzino & Logistica</h1>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
        <div className="space-y-4">
          <h2 className="text-xl font-bold text-slate-700 flex items-center gap-2">
            <span className="w-3 h-3 bg-yellow-400 rounded-full animate-pulse"></span>
            Flusso Ordini Magazzino
          </h2>
          <div className="grid grid-cols-1 gap-3">
            <div className="text-xs font-bold uppercase tracking-wider text-slate-500">Da prendere in carico</div>
            {ordini.filter((o) => o.stato === 'IN_PREPARAZIONE').map((o) => (
              <div
                key={o.id}
                onClick={() => fetchOrderDetails(o.id)}
                className={`p-6 bg-white rounded-2xl shadow-sm border-2 transition-all cursor-pointer ${selectedOrder === o.id ? 'border-blue-600' : 'border-transparent hover:border-slate-200'}`}
              >
                <div className="flex justify-between items-start">
                  <div>
                    <div className="text-lg font-black text-slate-900">{o.clienti.ragione_sociale}</div>
                    <div className="text-sm text-slate-500">Ordine #{o.id.slice(0, 8)}</div>
                  </div>
                  <div className="text-right">
                    <div className="text-sm font-bold text-blue-600">€{(o.totale_finale ?? o.totale_netto).toFixed(2)}</div>
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        updateStato(o.id, 'PRESO_IN_CARICO');
                      }}
                      className="mt-2 px-3 py-2 text-xs font-bold uppercase tracking-wider bg-slate-900 text-white rounded-lg hover:bg-slate-700"
                    >
                      Prendi in carico
                    </button>
                  </div>
                </div>
              </div>
            ))}

            <div className="text-xs font-bold uppercase tracking-wider text-slate-500 mt-4">In lavorazione</div>
            {ordini.filter((o) => o.stato === 'PRESO_IN_CARICO').map((o) => (
              <div
                key={o.id}
                onClick={() => fetchOrderDetails(o.id)}
                className={`p-6 bg-white rounded-2xl shadow-sm border-2 transition-all cursor-pointer ${selectedOrder === o.id ? 'border-blue-600' : 'border-transparent hover:border-slate-200'}`}
              >
                <div className="flex justify-between items-start">
                  <div>
                    <div className="text-lg font-black text-slate-900">{o.clienti.ragione_sociale}</div>
                    <div className="text-sm text-slate-500">Ordine #{o.id.slice(0, 8)}</div>
                  </div>
                  <div className="text-right">
                    <div className="text-sm font-bold text-blue-600">€{(o.totale_finale ?? o.totale_netto).toFixed(2)}</div>
                    <div className="text-[10px] text-slate-400 mt-1">
                      Preso in carico: {o.preso_in_carico_il ? new Date(o.preso_in_carico_il).toLocaleString() : '-'}
                    </div>
                  </div>
                </div>
              </div>
            ))}

            <div className="text-xs font-bold uppercase tracking-wider text-slate-500 mt-4">Pronto per DDT/Spedizione</div>
            {ordini.filter((o) => o.stato === 'PREPARATO').map((o) => (
              <div
                key={o.id}
                onClick={() => fetchOrderDetails(o.id)}
                className={`p-6 bg-white rounded-2xl shadow-sm border-2 transition-all cursor-pointer ${selectedOrder === o.id ? 'border-blue-600' : 'border-transparent hover:border-slate-200'}`}
              >
                <div className="flex justify-between items-start">
                  <div>
                    <div className="text-lg font-black text-slate-900">{o.clienti.ragione_sociale}</div>
                    <div className="text-sm text-slate-500">Ordine #{o.id.slice(0, 8)}</div>
                  </div>
                  <div className="text-right">
                    <div className="text-sm font-bold text-blue-600">€{(o.totale_finale ?? o.totale_netto).toFixed(2)}</div>
                    <div className="text-[10px] text-slate-400 mt-1">
                      Preparato: {o.preparato_il ? new Date(o.preparato_il).toLocaleString() : '-'}
                    </div>
                  </div>
                </div>
              </div>
            ))}

            <div className="text-xs font-bold uppercase tracking-wider text-slate-500 mt-6">Ordini evasi / storico</div>
            <div className="mt-2">
              <input
                value={storicoQuery}
                onChange={(e) => setStoricoQuery(e.target.value)}
                placeholder="Cerca per cliente, P.IVA, ID, corriere, tracking..."
                className="w-full px-4 py-3 text-sm bg-white border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>
            <div className="mt-3 grid grid-cols-1 gap-3">
              {storicoFiltered.map((o) => (
                <div
                  key={o.id}
                  onClick={() => fetchOrderDetails(o.id)}
                  className={`p-5 bg-white rounded-2xl shadow-sm border-2 transition-all cursor-pointer ${selectedOrder === o.id ? 'border-blue-600' : 'border-transparent hover:border-slate-200'}`}
                >
                  <div className="flex justify-between items-start gap-3">
                    <div>
                      <div className="text-base font-black text-slate-900">{o.clienti.ragione_sociale}</div>
                      <div className="text-xs text-slate-500">
                        #{o.id.slice(0, 8)} • {o.stato}
                      </div>
                      <div className="text-xs text-slate-500 mt-1">
                        Corriere: {o.corriere ?? '-'} • Tracking: {o.tracking ?? '-'}
                      </div>
                    </div>
                    <div className="text-right">
                      <div className="text-sm font-bold text-slate-900">€{(o.totale_finale ?? o.totale_netto).toFixed(2)}</div>
                      <div className="text-[10px] text-slate-400 mt-1">
                        Spedito: {o.data_spedizione || o.spedito_il ? new Date(o.data_spedizione ?? o.spedito_il ?? '').toLocaleString() : '-'}
                      </div>
                    </div>
                  </div>
                </div>
              ))}
              {!storicoFiltered.length ? (
                <div className="text-sm text-slate-400 px-2 py-3">Nessun ordine evaso trovato.</div>
              ) : null}
            </div>
          </div>
        </div>

        <div className="bg-white rounded-3xl shadow-xl border border-slate-200 p-8 min-h-[500px] flex flex-col">
          {selectedOrder ? (
            <>
              <div className="flex justify-between items-center mb-8 pb-6 border-b border-slate-100">
                <h2 className="text-2xl font-black text-slate-900">Spunta Prodotti</h2>
                <button onClick={() => setSelectedOrder(null)} className="text-slate-400 hover:text-slate-600 text-sm">Chiudi</button>
              </div>

              <div className="flex-1 space-y-4 overflow-y-auto pr-2">
                {dettagli.map(d => (
                  <button 
                    key={d.id} 
                    onClick={() => toggleSpunta(d.id)}
                    className={`w-full flex items-center gap-4 p-4 rounded-xl border-2 transition-all ${spunta[d.id] ? 'bg-green-50 border-green-500' : 'bg-slate-50 border-transparent hover:border-slate-200'}`}
                  >
                    <div className={`w-8 h-8 rounded-lg flex items-center justify-center border-2 ${spunta[d.id] ? 'bg-green-600 border-green-600 text-white' : 'bg-white border-slate-300'}`}>
                      {spunta[d.id] && '✓'}
                    </div>
                    <div className="flex-1 text-left">
                      <div className={`font-bold ${spunta[d.id] ? 'text-green-900 line-through opacity-50' : 'text-slate-900'}`}>
                        {d.prodotti.nome_prodotto}
                      </div>
                      <div className="text-xs text-slate-500">
                        Formato: {d.prodotti.formato} • Cartoni: {d.cartoni ?? '-'} • Unità: {d.quantita}
                      </div>
                    </div>
                  </button>
                ))}
              </div>

              <div className="mt-8 pt-8 border-t border-slate-100">
                <div className="bg-slate-50 border border-slate-200 rounded-2xl p-4 mb-4">
                  <div className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-3">Dati spedizione</div>
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                    <div className="space-y-1">
                      <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400">Corriere</div>
                      <input
                        value={shipCorriere}
                        onChange={(e) => setShipCorriere(e.target.value)}
                        placeholder="es. GLS, BRT, SDA..."
                        className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500"
                      />
                    </div>
                    <div className="space-y-1">
                      <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400">Tracking</div>
                      <input
                        value={shipTracking}
                        onChange={(e) => setShipTracking(e.target.value)}
                        placeholder="numero tracking"
                        className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500"
                      />
                    </div>
                    <div className="space-y-1">
                      <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400">Data spedizione</div>
                      <input
                        value={shipDate}
                        onChange={(e) => setShipDate(e.target.value)}
                        type="datetime-local"
                        className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500"
                      />
                    </div>
                  </div>

                  {selected?.stato === 'SPEDITO' || selected?.stato === 'CONSEGNATO' ? (
                    <button
                      onClick={() => selected && updateSpedizione(selected.id)}
                      className="mt-4 w-full bg-white border border-slate-300 text-slate-900 py-3 rounded-2xl font-black uppercase tracking-widest hover:bg-slate-100 transition-all"
                    >
                      Aggiorna dati spedizione
                    </button>
                  ) : null}
                </div>

                {selected?.stato !== 'SPEDITO' && selected?.stato !== 'CONSEGNATO' ? (
                  <button
                    onClick={() => updateStato(selectedOrder, 'PREPARATO')}
                    disabled={!dettagli.every((d) => spunta[d.id])}
                    className="w-full mb-3 bg-blue-600 text-white py-4 rounded-2xl font-black uppercase tracking-widest hover:bg-blue-700 disabled:bg-slate-200 disabled:text-slate-400 transition-all shadow-lg shadow-blue-100"
                  >
                    Segna Preparato
                  </button>
                ) : null}

                <button 
                  onClick={() => selected && handleShip(selected)}
                  disabled={
                    !selected ||
                    !shipCorriere.trim() ||
                    !dettagli.every((d) => spunta[d.id]) ||
                    (selected.stato !== 'PREPARATO' && profile?.ruolo !== 'ADMIN')
                  }
                  className="w-full bg-slate-900 text-white py-5 rounded-2xl font-black uppercase tracking-widest hover:bg-blue-600 disabled:bg-slate-200 disabled:text-slate-400 transition-all shadow-lg hover:shadow-blue-200 shadow-slate-100"
                >
                  Genera DDT e Spedisci
                </button>

                {selected?.stato === 'SPEDITO' ? (
                  <button
                    onClick={() => updateStato(selected.id, 'CONSEGNATO')}
                    className="w-full mt-3 bg-green-600 text-white py-4 rounded-2xl font-black uppercase tracking-widest hover:bg-green-700 transition-all shadow-lg shadow-green-100"
                  >
                    Segna Consegnato
                  </button>
                ) : null}

                {selected?.stato !== 'PREPARATO' && profile?.ruolo !== 'ADMIN' ? (
                  <div className="text-xs text-slate-500 mt-3">
                    Per spedire devi prima segnare l’ordine come PREPARATO. La generazione DDT può essere gestita anche da ADMIN.
                  </div>
                ) : null}
              </div>
            </>
          ) : (
            <div className="flex flex-col items-center justify-center flex-1 text-center opacity-30">
              <div className="w-20 h-20 bg-slate-100 rounded-full mb-4 flex items-center justify-center text-4xl">📦</div>
              <p className="font-bold">Seleziona un ordine per iniziare la preparazione</p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
