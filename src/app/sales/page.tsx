'use client';

import { useEffect, useState } from 'react';
import { supabase } from '@/lib/supabase';
import { Cliente, Prodotto, ListinoSconto, Ordine } from '@/types/database';

type TipoOrdine = 'CONTINUATIVO' | 'UNICO' | 'SPORADICO';

type CartItem = {
  prodottoId: string;
  cartoni: number;
  prezzo: number;
  sconto: number;
  scontoSuggerito: number;
};

export default function SalesPOSPage() {
  const [clienti, setClienti] = useState<Cliente[]>([]);
  const [prodotti, setProdotti] = useState<Prodotto[]>([]);
  const [listini, setListini] = useState<ListinoSconto[]>([]);
  const [ordini, setOrdini] = useState<Array<Ordine & { clienti: Cliente }>>([]);
  const [selectedCliente, setSelectedCliente] = useState<Cliente | null>(null);
  const [cart, setCart] = useState<CartItem[]>([]);
  const [search, setSearch] = useState('');
  const [tipoOrdine, setTipoOrdine] = useState<TipoOrdine>('SPORADICO');
  const [sendEmail, setSendEmail] = useState(false);
  const [loading, setLoading] = useState(true);
  const [activeView, setActiveView] = useState<'NUOVO' | 'ORDINI'>('NUOVO');
  const [ordersTab, setOrdersTab] = useState<'IN_CORSO' | 'PROCESSATI'>('IN_CORSO');
  const [ordersQuery, setOrdersQuery] = useState('');
  const [ordersLoading, setOrdersLoading] = useState(false);

  const refreshOrders = async () => {
    setOrdersLoading(true);
    const { data, error } = await supabase
      .from('ordini')
      .select('*, clienti(*)')
      .order('data_ordine', { ascending: false })
      .limit(200);
    if (error) {
      alert(`Errore lettura ordini: ${error.message}`);
      setOrdersLoading(false);
      return;
    }
    setOrdini((data as unknown as Array<Ordine & { clienti: Cliente }>) ?? []);
    setOrdersLoading(false);
  };

  useEffect(() => {
    async function fetchData() {
      const { data: c } = await supabase.from('clienti').select('*');
      const { data: p } = await supabase.from('prodotti').select('*');
      const { data: l } = await supabase.from('listini_sconti').select('*');

      if (c) setClienti(c);
      if (p) setProdotti(p);
      if (l) setListini(l);
      await refreshOrders();
      setLoading(false);
    }
    fetchData();
  }, []);

  const filteredClienti = clienti.filter(
    (c) => c.ragione_sociale.toLowerCase().includes(search.toLowerCase()) || c.p_iva.includes(search),
  );

  const getScontoSuggerito = (cliente: Cliente, tipo: TipoOrdine) => {
    const listino = listini.find((l) => l.categoria_cliente === cliente.categoria);
    const scontoListino = Number(listino?.percentuale_sconto_default ?? 0);
    const scontoPrimoOrdine = !cliente.primo_ordine_effettuato ? 10 : 0;
    const scontoCliente = Number(cliente.sconto_personalizzato ?? 0);
    const base = Math.max(scontoListino, scontoPrimoOrdine, scontoCliente);
    const deltaTipo = tipo === 'CONTINUATIVO' ? 2 : tipo === 'UNICO' ? -1 : 0;
    return Number(Math.max(0, Math.min(50, base + deltaTipo)).toFixed(2));
  };

  const addToCart = (prodotto: Prodotto) => {
    if (!selectedCliente) return alert('Seleziona prima un cliente');
    const scontoSuggerito = getScontoSuggerito(selectedCliente, tipoOrdine);

    const existing = cart.find((item) => item.prodottoId === prodotto.id);
    if (existing) {
      setCart((prev) =>
        prev.map((item) => (item.prodottoId === prodotto.id ? { ...item, cartoni: item.cartoni + 1 } : item)),
      );
      return;
    }

    setCart((prev) => [
      ...prev,
      {
        prodottoId: prodotto.id,
        cartoni: 1,
        prezzo: prodotto.prezzo_base,
        sconto: scontoSuggerito,
        scontoSuggerito,
      },
    ]);
  };

  const updateQuantity = (prodottoId: string, cartoni: number) => {
    const qta = Math.max(1, Number.isFinite(cartoni) ? cartoni : 1);
    setCart((prev) => prev.map((item) => (item.prodottoId === prodottoId ? { ...item, cartoni: qta } : item)));
  };

  const updateSconto = (prodottoId: string, sconto: number) => {
    const safe = Math.max(0, Math.min(50, Number.isFinite(sconto) ? sconto : 0));
    setCart((prev) => prev.map((item) => (item.prodottoId === prodottoId ? { ...item, sconto: safe } : item)));
  };

  const removeFromCart = (prodottoId: string) => {
    setCart((prev) => prev.filter((item) => item.prodottoId !== prodottoId));
  };

  const calculateTotals = () => {
    let lordo = 0;
    let netto = 0;
    let iva = 0;
    cart.forEach((item) => {
      const prodotto = prodotti.find((p) => p.id === item.prodottoId);
      const pezzi = prodotto?.pezzi_per_cartone ?? 1;
      const unita = item.cartoni * pezzi;
      const ivaPercent = Number(prodotto?.iva_percentuale ?? 4);
      const rigaLordo = item.prezzo * unita;
      const rigaNetto = rigaLordo * (1 - item.sconto / 100);
      const rigaIva = rigaNetto * (ivaPercent / 100);
      lordo += rigaLordo;
      netto += rigaNetto;
      iva += rigaIva;
    });
    const totale = netto + iva;
    return {
      lordo,
      netto,
      iva: Number(iva.toFixed(2)),
      totale: Number(totale.toFixed(2)),
    };
  };

  const handleOrderSubmit = async () => {
    if (!selectedCliente || cart.length === 0) return;

    const totals = calculateTotals();
    const {
      data: { session },
    } = await supabase.auth.getSession();
    if (!session) {
      alert('Sessione non valida. Effettua nuovamente l’accesso.');
      return;
    }

    const profiloRes = await supabase
      .from('profili')
      .select('id')
      .eq('user_id', session.user.id)
      .maybeSingle();
    let profilo = profiloRes.data;

    if (profiloRes.error || !profilo?.id) {
      if (profiloRes.error) {
        alert(
          `Errore lettura profilo (probabile duplicato o policy RLS).\nDettaglio: ${profiloRes.error.message}\n\nVerifica in Supabase che esista UNA sola riga in profili per questo user_id: ${session.user.id}`,
        );
        return;
      }
      const nome = session.user.email ?? 'Admin';
      const { data: created, error: createError } = await supabase
        .from('profili')
        .insert({ user_id: session.user.id, ruolo: 'ADMIN', nome })
        .select('id')
        .single();

      if (createError || !created?.id) {
        alert(
          `Profilo non configurato per questo utente.\nUser ID: ${session.user.id}\n\nInserisci una riga in profili (SQL Editor) e riprova.\nDettaglio: ${createError?.message ?? 'Errore sconosciuto'}`,
        );
        return;
      }
      profilo = created;
    }
    
    const { data: ordine, error: orderError } = await supabase
      .from('ordini')
      .insert({
        cliente_id: selectedCliente.id,
        creato_da: profilo.id,
        tipo_ordine: tipoOrdine,
        totale_lordo: Number(totals.lordo.toFixed(2)),
        totale_netto: Number(totals.netto.toFixed(2)),
        iva_percentuale: null,
        totale_iva: totals.iva,
        totale_finale: totals.totale,
        stato: 'IN_PREPARAZIONE',
      })
      .select()
      .single();

    if (orderError) {
      alert(
        `Errore salvataggio ordine: ${orderError.message}\n\nTipico: profilo mancante/ruolo errato o RLS (403).`,
      );
      return;
    }

    const dettagli = cart.map((item) => {
      const prodotto = prodotti.find((p) => p.id === item.prodottoId);
      const pezzi = prodotto?.pezzi_per_cartone ?? 1;
      const ivaPercent = Number(prodotto?.iva_percentuale ?? 4);
      const unita = item.cartoni * pezzi;
      const rigaLordo = item.prezzo * unita;
      const rigaNetto = rigaLordo * (1 - item.sconto / 100);
      const rigaIva = Number((rigaNetto * (ivaPercent / 100)).toFixed(2));
      return {
        ordine_id: ordine.id,
        prodotto_id: item.prodottoId,
        cartoni: item.cartoni,
        quantita: unita,
        prezzo_applicato: item.prezzo,
        sconto_linea: item.sconto,
        iva_percentuale: ivaPercent,
        totale_iva_linea: rigaIva,
      };
    });

    const { data: dettagliRows, error: detailError } = await supabase.from('ordine_dettagli').insert(dettagli).select();
    if (detailError) {
      alert(`Errore salvataggio dettagli: ${detailError.message}`);
      return;
    }

    if (dettagliRows?.length) {
      const byProduct = new Map(
        cart.map((item) => [item.prodottoId, { scontoSuggerito: item.scontoSuggerito, sconto: item.sconto }]),
      );
      const eccezioni = dettagliRows
        .map((row) => {
          const source = byProduct.get(row.prodotto_id);
          if (!source) return null;
          if (Number(source.scontoSuggerito) === Number(source.sconto)) return null;
          return {
            ordine_dettaglio_id: row.id,
            creato_da: profilo.id,
            sconto_precedente: source.scontoSuggerito,
            sconto_applicato: source.sconto,
            motivo: `Override manuale - tipo ordine ${tipoOrdine}`,
          };
        })
        .filter(Boolean) as Array<{
        ordine_dettaglio_id: string;
        creato_da: string;
        sconto_precedente: number;
        sconto_applicato: number;
        motivo: string;
      }>;

      if (eccezioni.length) {
        await supabase.from('sconto_eccezioni').insert(eccezioni);
      }
    }

    alert('Ordine inviato con successo!');

    if (sendEmail) {
      const email = selectedCliente.email ?? '';
      if (!email) {
        alert('Ordine salvato, ma il cliente non ha email.');
      } else {
        const subject = `Conferma ordine ${ordine.id.slice(0, 8)} - OTB`;
        const righeHtml = cart
          .map((item) => {
            const p = prodotti.find((prod) => prod.id === item.prodottoId);
            const pezzi = p?.pezzi_per_cartone ?? 1;
            const unita = item.cartoni * pezzi;
            const ivaPercent = Number(p?.iva_percentuale ?? 4);
            const rigaLordo = item.prezzo * unita;
            const rigaNetto = rigaLordo * (1 - item.sconto / 100);
            const rigaIva = rigaNetto * (ivaPercent / 100);
            const rigaTot = rigaNetto + rigaIva;
            return `<tr>
              <td>${p?.nome_prodotto ?? ''}</td>
              <td style="text-align:right">${item.cartoni}</td>
              <td style="text-align:right">${unita}</td>
              <td style="text-align:right">€${item.prezzo.toFixed(2)}</td>
              <td style="text-align:right">${item.sconto.toFixed(2)}%</td>
              <td style="text-align:right">${ivaPercent.toFixed(2)}%</td>
              <td style="text-align:right">€${rigaTot.toFixed(2)}</td>
            </tr>`;
          })
          .join('');

        const html = `<div>
          <h2>Conferma ordine</h2>
          <div><strong>Cliente:</strong> ${selectedCliente.ragione_sociale}</div>
          <div><strong>Ordine:</strong> ${ordine.id}</div>
          <div><strong>Data:</strong> ${new Date().toLocaleString()}</div>
          <br/>
          <table style="width:100%; border-collapse:collapse" border="1" cellpadding="6">
            <thead>
              <tr>
                <th style="text-align:left">Prodotto</th>
                <th style="text-align:right">Cartoni</th>
                <th style="text-align:right">Unità</th>
                <th style="text-align:right">Prezzo unit.</th>
                <th style="text-align:right">Sconto</th>
                <th style="text-align:right">IVA</th>
                <th style="text-align:right">Totale riga</th>
              </tr>
            </thead>
            <tbody>${righeHtml}</tbody>
          </table>
          <br/>
          <div><strong>Imponibile:</strong> €${totals.netto.toFixed(2)}</div>
          <div><strong>IVA:</strong> €${totals.iva.toFixed(2)}</div>
          <div><strong>Totale:</strong> €${totals.totale.toFixed(2)}</div>
        </div>`;

        const resp = await fetch('/api/send-order-email', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ to: email, subject, html }),
        });

        if (!resp.ok) {
          alert('Ordine salvato, ma invio email fallito.');
        }
      }
    }

    setCart([]);
    setSelectedCliente(null);
    await refreshOrders();
    setActiveView('ORDINI');
    setOrdersTab('IN_CORSO');
  };

  if (loading) return <div>Caricamento...</div>;

  const statoBadgeClass = (stato: Ordine['stato']) => {
    if (stato === 'IN_PREPARAZIONE') return 'bg-yellow-100 text-yellow-800';
    if (stato === 'PRESO_IN_CARICO') return 'bg-blue-100 text-blue-800';
    if (stato === 'PREPARATO') return 'bg-purple-100 text-purple-800';
    if (stato === 'SPEDITO') return 'bg-slate-200 text-slate-900';
    if (stato === 'CONSEGNATO') return 'bg-green-100 text-green-800';
    return 'bg-slate-100 text-slate-700';
  };

  const inCorsoStati: Ordine['stato'][] = ['IN_PREPARAZIONE', 'PRESO_IN_CARICO', 'PREPARATO'];
  const processatiStati: Ordine['stato'][] = ['SPEDITO', 'CONSEGNATO'];
  const q = ordersQuery.trim().toLowerCase();
  const ordiniFiltered = ordini
    .filter((o) => (ordersTab === 'IN_CORSO' ? inCorsoStati.includes(o.stato) : processatiStati.includes(o.stato)))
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

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-2">
          <button
            onClick={() => setActiveView('NUOVO')}
            className={[
              'px-4 py-2 rounded-xl text-sm font-black uppercase tracking-widest border transition-colors',
              activeView === 'NUOVO' ? 'bg-slate-900 text-white border-slate-900' : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50',
            ].join(' ')}
          >
            Nuovo Ordine
          </button>
          <button
            onClick={() => setActiveView('ORDINI')}
            className={[
              'px-4 py-2 rounded-xl text-sm font-black uppercase tracking-widest border transition-colors',
              activeView === 'ORDINI' ? 'bg-slate-900 text-white border-slate-900' : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50',
            ].join(' ')}
          >
            Ordini
          </button>
        </div>

        {activeView === 'ORDINI' ? (
          <div className="flex items-center gap-2">
            <button
              onClick={() => refreshOrders()}
              className="px-3 py-2 text-xs font-bold uppercase tracking-wider bg-white border border-slate-200 rounded-lg hover:bg-slate-50"
            >
              Aggiorna
            </button>
          </div>
        ) : null}
      </div>

      {activeView === 'ORDINI' ? (
        <div className="space-y-4">
          <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
            <div className="flex items-center gap-2">
              <button
                onClick={() => setOrdersTab('IN_CORSO')}
                className={[
                  'px-4 py-2 rounded-xl text-sm font-black uppercase tracking-widest border transition-colors',
                  ordersTab === 'IN_CORSO'
                    ? 'bg-blue-600 text-white border-blue-600'
                    : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50',
                ].join(' ')}
              >
                In corso ({ordini.filter((o) => inCorsoStati.includes(o.stato)).length})
              </button>
              <button
                onClick={() => setOrdersTab('PROCESSATI')}
                className={[
                  'px-4 py-2 rounded-xl text-sm font-black uppercase tracking-widest border transition-colors',
                  ordersTab === 'PROCESSATI'
                    ? 'bg-green-600 text-white border-green-600'
                    : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50',
                ].join(' ')}
              >
                Processati ({ordini.filter((o) => processatiStati.includes(o.stato)).length})
              </button>
            </div>

            <input
              value={ordersQuery}
              onChange={(e) => setOrdersQuery(e.target.value)}
              placeholder="Cerca per cliente, P.IVA, ID, corriere, tracking..."
              className="w-full md:w-[28rem] px-4 py-3 text-sm bg-white border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>

          {ordersLoading ? <div className="text-sm text-slate-500">Aggiornamento ordini...</div> : null}

          <div className="grid grid-cols-1 gap-3">
            {ordiniFiltered.map((o) => (
              <div key={o.id} className="bg-white border border-slate-200 rounded-2xl p-5">
                <div className="flex flex-col gap-3 md:flex-row md:items-start md:justify-between">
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

                  <div className="flex items-center gap-3 md:flex-col md:items-end md:gap-2">
                    <div className={['px-2.5 py-1 rounded-lg text-[10px] font-black uppercase tracking-widest', statoBadgeClass(o.stato)].join(' ')}>
                      {o.stato}
                    </div>
                    <div className="text-sm font-black text-slate-900">
                      €{Number(o.totale_finale ?? o.totale_netto).toFixed(2)}
                    </div>
                  </div>
                </div>
              </div>
            ))}

            {!ordiniFiltered.length ? (
              <div className="text-sm text-slate-500 bg-slate-50 border border-slate-200 rounded-2xl p-6">
                Nessun ordine trovato.
              </div>
            ) : null}
          </div>
        </div>
      ) : (
        <div className="flex flex-col md:flex-row gap-6">
          <div className="flex-1 overflow-y-auto">
            <h1 className="text-2xl font-bold mb-6">Nuovo Ordine</h1>

            {!selectedCliente ? (
              <div className="mb-8 bg-white p-4 rounded-xl shadow-sm border border-slate-200">
                <label className="block text-sm font-medium mb-2">Ricerca Cliente</label>
                <input
                  type="text"
                  placeholder="Cerca per nome o P.IVA..."
                  className="w-full p-3 border border-slate-300 rounded-lg focus:ring-blue-500 focus:border-blue-500"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                />
                <div className="mt-4 space-y-2 max-h-48 overflow-y-auto">
                  {filteredClienti.map((c) => (
                    <button
                      key={c.id}
                      onClick={() => {
                        setSelectedCliente(c);
                        if (c.frequenza_ordine) setTipoOrdine(c.frequenza_ordine);
                        setSendEmail(Boolean(c.invia_copia_ordine));
                      }}
                      className="w-full text-left p-3 hover:bg-slate-50 rounded-lg border border-transparent hover:border-slate-200 transition-colors"
                    >
                      <div className="font-bold">{c.ragione_sociale}</div>
                      <div className="text-xs text-slate-500">{c.p_iva} - {c.categoria}</div>
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              <div className="mb-8 bg-blue-50 p-4 rounded-xl border border-blue-200 flex justify-between items-center">
                <div>
                  <div className="text-sm text-blue-600 font-semibold">Cliente Selezionato</div>
                  <div className="text-lg font-bold text-blue-900">{selectedCliente.ragione_sociale}</div>
                  <div className="text-xs text-blue-700 mt-1">
                    Frequenza cliente: {selectedCliente.frequenza_ordine ?? 'SPORADICO'}
                    {selectedCliente.sconto_personalizzato != null
                      ? ` • Sconto cliente ${selectedCliente.sconto_personalizzato}%`
                      : ''}
                  </div>
                  {!selectedCliente.primo_ordine_effettuato && (
                    <span className="inline-block mt-1 px-2 py-0.5 bg-yellow-400 text-yellow-900 text-[10px] font-bold rounded uppercase">
                      Nuovo Cliente - Sconto Prova Suggerito
                    </span>
                  )}
                </div>
                <button onClick={() => setSelectedCliente(null)} className="text-sm text-blue-700 underline">
                  Cambia
                </button>
              </div>
            )}

            <div className="mb-6 bg-white p-4 rounded-xl shadow-sm border border-slate-200">
              <label className="block text-sm font-medium mb-2">Tipo Ordine</label>
              <select
                value={tipoOrdine}
                onChange={(e) => setTipoOrdine(e.target.value as TipoOrdine)}
                className="w-full p-3 border border-slate-300 rounded-lg bg-white"
              >
                <option value="CONTINUATIVO">Ricorrente</option>
                <option value="SPORADICO">Occasionale</option>
                <option value="UNICO">Una tantum</option>
              </select>
              <div className="text-xs text-slate-500 mt-2">
                Sconto suggerito = listino base + profilo cliente, corretto dal tipo ordine.
              </div>
            </div>

            <div className="grid grid-cols-2 lg:grid-cols-3 gap-4">
              {prodotti.map((p) => (
                <button
                  key={p.id}
                  onClick={() => addToCart(p)}
                  className="p-4 bg-white rounded-xl shadow-sm border border-slate-200 hover:border-blue-500 active:scale-95 transition-all flex flex-col items-center justify-center text-center h-36"
                >
                  <div className="text-sm font-bold leading-tight">{p.nome_prodotto}</div>
                  <div className="text-xs text-slate-500 mt-1">{p.formato}</div>
                  {p.pezzi_per_cartone ? (
                    <div className="text-[11px] text-slate-500 mt-1">Cartone: {p.pezzi_per_cartone} pz</div>
                  ) : null}
                  <div className="text-blue-600 font-bold mt-2">€{p.prezzo_base.toFixed(2)}</div>
                </button>
              ))}
            </div>
          </div>

          <div className="w-full md:w-[28rem] bg-white border border-slate-200 rounded-2xl p-6 flex flex-col h-fit">
            <h2 className="text-xl font-bold mb-6">Riepilogo Ordine</h2>

            <div className="flex-1 overflow-y-auto space-y-4">
              {cart.length === 0 ? (
                <div className="text-center text-slate-400 mt-10 italic">Nessun prodotto selezionato</div>
              ) : (
                cart.map((item) => {
                  const p = prodotti.find((prod) => prod.id === item.prodottoId);
                  const pezzi = p?.pezzi_per_cartone ?? 1;
                  const unita = item.cartoni * pezzi;
                  return (
                    <div key={item.prodottoId} className="border-b border-slate-100 pb-4">
                      <div className="flex justify-between items-start gap-3">
                        <div>
                          <div className="text-sm font-bold">{p?.nome_prodotto}</div>
                          <div className="text-xs text-slate-500">
                            €{item.prezzo.toFixed(2)} unit.
                            {p?.pezzi_per_cartone ? ` • ${p.pezzi_per_cartone} pz/cartone` : ''}
                          </div>
                        </div>
                        <div className="text-sm font-bold">
                          €{(item.prezzo * unita * (1 - item.sconto / 100)).toFixed(2)}
                        </div>
                      </div>

                      <div className="mt-3 grid grid-cols-3 gap-2">
                        <div className="col-span-1">
                          <label className="text-[10px] uppercase tracking-wider text-slate-500">Cartoni</label>
                          <div className="flex items-center gap-1 mt-1">
                            <button
                              onClick={() => updateQuantity(item.prodottoId, item.cartoni - 1)}
                              className="px-2 py-1 rounded bg-slate-100 hover:bg-slate-200"
                            >
                              -
                            </button>
                            <input
                              type="number"
                              min={1}
                              value={item.cartoni}
                              onChange={(e) => updateQuantity(item.prodottoId, Number(e.target.value))}
                              className="w-full px-2 py-1 border border-slate-300 rounded text-sm"
                            />
                            <button
                              onClick={() => updateQuantity(item.prodottoId, item.cartoni + 1)}
                              className="px-2 py-1 rounded bg-slate-100 hover:bg-slate-200"
                            >
                              +
                            </button>
                          </div>
                          <div className="text-[10px] text-slate-400 mt-1">Unità: {unita}</div>
                        </div>

                        <div className="col-span-1">
                          <label className="text-[10px] uppercase tracking-wider text-slate-500">Sconto %</label>
                          <input
                            type="number"
                            min={0}
                            max={50}
                            value={item.sconto}
                            onChange={(e) => updateSconto(item.prodottoId, Number(e.target.value))}
                            className="mt-1 w-full px-2 py-1 border border-slate-300 rounded text-sm"
                          />
                          <div className="text-[10px] text-slate-400 mt-1">Suggerito: {item.scontoSuggerito}%</div>
                        </div>

                        <div className="col-span-1 flex items-end justify-end">
                          <button
                            onClick={() => removeFromCart(item.prodottoId)}
                            className="px-3 py-1.5 text-xs font-bold uppercase tracking-wider bg-red-50 text-red-700 border border-red-200 rounded hover:bg-red-100"
                          >
                            Rimuovi
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })
              )}
            </div>

            <div className="mt-6 space-y-2 border-t border-slate-200 pt-6">
              <div className="flex justify-between text-sm text-slate-600">
                <span>Totale Lordo:</span>
                <span>€{calculateTotals().lordo.toFixed(2)}</span>
              </div>
              <div className="flex justify-between text-xl font-black text-slate-900">
                <span>Imponibile:</span>
                <span>€{calculateTotals().netto.toFixed(2)}</span>
              </div>
              <div className="flex justify-between text-sm text-slate-600">
                <span>IVA:</span>
                <span>€{calculateTotals().iva.toFixed(2)}</span>
              </div>
              <div className="flex justify-between text-xl font-black text-slate-900">
                <span>Totale:</span>
                <span>€{calculateTotals().totale.toFixed(2)}</span>
              </div>
              <label className="mt-2 flex items-center gap-3 text-sm font-semibold text-slate-700">
                <input
                  type="checkbox"
                  checked={sendEmail}
                  onChange={(e) => setSendEmail(e.target.checked)}
                  className="h-5 w-5"
                />
                Invia copia ordine via email
              </label>
              <button
                disabled={!selectedCliente || cart.length === 0}
                onClick={handleOrderSubmit}
                className="w-full mt-4 bg-blue-600 text-white py-4 rounded-xl font-bold hover:bg-blue-700 disabled:bg-slate-300 disabled:cursor-not-allowed transition-colors"
              >
                Invia Ordine al Magazzino
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
