'use client';

import { useEffect, useState } from 'react';
import { supabase } from '@/lib/supabase';
import { Cliente } from '@/types/database';
import dynamic from 'next/dynamic';
import 'leaflet/dist/leaflet.css';

const MapContainer = dynamic(() => import('react-leaflet').then(m => m.MapContainer), { ssr: false });
const TileLayer = dynamic(() => import('react-leaflet').then(m => m.TileLayer), { ssr: false });
const Marker = dynamic(() => import('react-leaflet').then(m => m.Marker), { ssr: false });
const Popup = dynamic(() => import('react-leaflet').then(m => m.Popup), { ssr: false });

export default function SalesDashboard() {
  const [clienti, setClienti] = useState<Cliente[]>([]);
  const [stats, setStats] = useState({ totali: 0, nuovi: 0, volumi: 0 });
  const [leaflet, setLeaflet] = useState<typeof import('leaflet') | null>(null);

  useEffect(() => {
    import('leaflet').then((l) => {
      setLeaflet(l);
      const proto = l.Icon.Default.prototype as unknown as { _getIconUrl?: unknown };
      delete proto._getIconUrl;
      l.Icon.Default.mergeOptions({
        iconRetinaUrl: 'https://unpkg.com/leaflet@1.7.1/dist/images/marker-icon-2x.png',
        iconUrl: 'https://unpkg.com/leaflet@1.7.1/dist/images/marker-icon.png',
        shadowUrl: 'https://unpkg.com/leaflet@1.7.1/dist/images/marker-shadow.png',
      });
    });

    async function fetchData() {
      const { data: c } = await supabase.from('clienti').select('*');
      const { data: o } = await supabase.from('ordini').select('totale_netto, totale_finale');
      
      if (c) {
        setClienti(c);
        setStats({
          totali: c.length,
          nuovi: c.filter(cl => !cl.primo_ordine_effettuato).length,
          volumi:
            o?.reduce((acc, curr) => acc + Number(curr.totale_finale ?? curr.totale_netto), 0) || 0
        });
      }
    }
    fetchData();
  }, []);

  return (
    <div className="space-y-8">
      <h1 className="text-3xl font-black text-slate-900 uppercase tracking-tight">Analisi Geografica & Vendite</h1>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <div className="bg-white p-6 rounded-3xl shadow-sm border border-slate-200">
          <div className="text-slate-500 text-sm font-bold uppercase mb-2">Clienti Totali</div>
          <div className="text-4xl font-black text-slate-900">{stats.totali}</div>
        </div>
        <div className="bg-blue-600 p-6 rounded-3xl shadow-lg shadow-blue-100">
          <div className="text-blue-100 text-sm font-bold uppercase mb-2">Clienti Potenziali (Sconto Prova)</div>
          <div className="text-4xl font-black text-white">{stats.nuovi}</div>
        </div>
        <div className="bg-white p-6 rounded-3xl shadow-sm border border-slate-200">
          <div className="text-slate-500 text-sm font-bold uppercase mb-2">Volume Vendite Totale</div>
          <div className="text-4xl font-black text-green-600">€{stats.volumi.toLocaleString()}</div>
        </div>
      </div>

      {/* Mappa */}
      <div className="bg-white p-4 rounded-3xl shadow-xl border border-slate-200 h-[600px] relative z-0 overflow-hidden">
        <h2 className="text-lg font-bold p-4 text-slate-700">Copertura Territoriale Promozione</h2>
        {typeof window !== 'undefined' && leaflet && (
          <MapContainer center={[41.1171, 16.8719]} zoom={10} style={{ height: '500px', width: '100%', borderRadius: '1.5rem' }}>
            <TileLayer
              url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
              attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
            />
            {clienti.map(c => (
              c.lat && c.lng && (
                <Marker key={c.id} position={[c.lat, c.lng]}>
                  <Popup>
                    <div className="p-2">
                      <div className="font-bold text-lg">{c.ragione_sociale}</div>
                      <div className="text-sm text-slate-600">{[c.indirizzo, c.cap, c.citta].filter(Boolean).join(', ')}</div>
                      <div className={`mt-2 inline-block px-2 py-1 rounded text-[10px] font-bold uppercase ${c.primo_ordine_effettuato ? 'bg-green-100 text-green-700' : 'bg-yellow-100 text-yellow-700'}`}>
                        {c.primo_ordine_effettuato ? 'Cliente Attivo' : 'Sconto Prova Disponibile'}
                      </div>
                    </div>
                  </Popup>
                </Marker>
              )
            ))}
          </MapContainer>
        )}
      </div>
    </div>
  );
}
