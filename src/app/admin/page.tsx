import Link from 'next/link';

export default function AdminPage() {
  return (
    <div className="space-y-8">
      <h1 className="text-3xl font-black text-slate-900 uppercase tracking-tight">Amministrazione</h1>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <Link
          href="/admin/clienti"
          className="p-6 bg-white rounded-xl shadow-sm border border-slate-200 hover:border-blue-500 transition-colors"
        >
          <div className="text-lg font-bold text-slate-900 mb-2">Rubrica Clienti</div>
          <div className="text-sm text-slate-600">Crea, modifica e ricerca clienti.</div>
        </Link>

        <Link
          href="/admin/prodotti"
          className="p-6 bg-white rounded-xl shadow-sm border border-slate-200 hover:border-blue-500 transition-colors"
        >
          <div className="text-lg font-bold text-slate-900 mb-2">Catalogo Prodotti</div>
          <div className="text-sm text-slate-600">Gestione referenze, formati e prezzi.</div>
        </Link>

        <Link
          href="/admin/listini"
          className="p-6 bg-white rounded-xl shadow-sm border border-slate-200 hover:border-blue-500 transition-colors"
        >
          <div className="text-lg font-bold text-slate-900 mb-2">Listini & Sconti</div>
          <div className="text-sm text-slate-600">Sconti default per categoria cliente.</div>
        </Link>
      </div>
    </div>
  );
}
