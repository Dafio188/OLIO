export type Role = 'ADMIN' | 'OTB_SALES' | 'WAREHOUSE' | 'OTB_OFFICE';

export interface Profile {
  id: string;
  user_id: string;
  ruolo: Role;
  nome: string;
}

export interface Cliente {
  id: string;
  ragione_sociale: string;
  p_iva: string;
  categoria: 'NEGOZIO' | 'RISTORANTE' | 'GROSSISTA';
  lat: number | null;
  lng: number | null;
  indirizzo: string | null;
  citta?: string | null;
  cap?: string | null;
  frequenza_ordine?: 'CONTINUATIVO' | 'UNICO' | 'SPORADICO' | null;
  sconto_personalizzato?: number | null;
  email?: string | null;
  cellulare?: string | null;
  invia_copia_ordine?: boolean | null;
  primo_ordine_effettuato: boolean;
}

export interface Prodotto {
  id: string;
  nome_prodotto: string;
  formato: string;
  prezzo_base: number;
  categoria_prodotto: string;
  pezzi_per_cartone?: number | null;
  iva_percentuale?: number | null;
}

export interface ListinoSconto {
  id: string;
  categoria_cliente: string;
  percentuale_sconto_default: number;
}

export type OrdineStato = 'IN_PREPARAZIONE' | 'PRESO_IN_CARICO' | 'PREPARATO' | 'SPEDITO' | 'CONSEGNATO';

export interface Ordine {
  id: string;
  cliente_id: string;
  creato_da: string;
  data_ordine: string;
  stato: OrdineStato;
  tipo_ordine?: 'CONTINUATIVO' | 'UNICO' | 'SPORADICO' | null;
  totale_lordo: number;
  totale_netto: number;
  iva_percentuale?: number | null;
  totale_iva?: number | null;
  totale_finale?: number | null;
  corriere?: string | null;
  tracking?: string | null;
  data_spedizione?: string | null;
  preso_in_carico_da?: string | null;
  preso_in_carico_il?: string | null;
  preparato_da?: string | null;
  preparato_il?: string | null;
  spedito_da?: string | null;
  spedito_il?: string | null;
}

export interface OrdineDettaglio {
  id: string;
  ordine_id: string;
  prodotto_id: string;
  cartoni?: number | null;
  quantita: number;
  prezzo_applicato: number;
  sconto_linea: number;
  iva_percentuale?: number | null;
  totale_iva_linea?: number | null;
}
