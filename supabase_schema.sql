-- Database Migration: SOL-Promotion

-- Enable Extensions
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

CREATE OR REPLACE FUNCTION public.current_profile_id()
RETURNS uuid
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT id FROM public.profili WHERE user_id = auth.uid() LIMIT 1
$$;

CREATE OR REPLACE FUNCTION public.current_role()
RETURNS text
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT ruolo FROM public.profili WHERE user_id = auth.uid() LIMIT 1
$$;

CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT public.current_role() = 'ADMIN'
$$;

CREATE OR REPLACE FUNCTION public.is_sales()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT public.current_role() = 'OTB_SALES'
$$;

CREATE OR REPLACE FUNCTION public.is_warehouse()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT public.current_role() = 'WAREHOUSE'
$$;

CREATE OR REPLACE FUNCTION public.is_office()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT public.current_role() = 'OTB_OFFICE'
$$;

-- Enable RLS
-- profili: (id, user_id, ruolo [ADMIN, OTB_SALES, WAREHOUSE], nome)
CREATE TABLE IF NOT EXISTS profili (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE,
  ruolo TEXT CHECK (ruolo IN ('ADMIN', 'OTB_SALES', 'WAREHOUSE', 'OTB_OFFICE')),
  nome TEXT NOT NULL,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL
);

ALTER TABLE profili DROP CONSTRAINT IF EXISTS profili_ruolo_check;
ALTER TABLE profili
ADD CONSTRAINT profili_ruolo_check
CHECK (ruolo IN ('ADMIN', 'OTB_SALES', 'WAREHOUSE', 'OTB_OFFICE'));

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'profili_user_id_key'
  ) THEN
    IF EXISTS (
      SELECT 1
      FROM public.profili
      GROUP BY user_id
      HAVING COUNT(*) > 1
    ) THEN
      RAISE NOTICE 'Vincolo UNIQUE su profili.user_id non applicato: esistono duplicati. Rimuovi i duplicati e rilancia lo schema.';
    ELSE
      ALTER TABLE public.profili
      ADD CONSTRAINT profili_user_id_key UNIQUE (user_id);
    END IF;
  END IF;
END
$$;

-- clienti: (id, ragione_sociale, p_iva, categoria [NEGOZIO, RISTORANTE, GROSSISTA], lat, lng, indirizzo, primo_ordine_effettuato [bool])
CREATE TABLE IF NOT EXISTS clienti (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  ragione_sociale TEXT NOT NULL,
  p_iva TEXT UNIQUE NOT NULL,
  categoria TEXT CHECK (categoria IN ('NEGOZIO', 'RISTORANTE', 'GROSSISTA')),
  lat DOUBLE PRECISION,
  lng DOUBLE PRECISION,
  indirizzo TEXT,
  citta TEXT,
  cap TEXT,
  frequenza_ordine TEXT CHECK (frequenza_ordine IN ('CONTINUATIVO', 'UNICO', 'SPORADICO')),
  sconto_personalizzato DECIMAL(5,2),
  email TEXT,
  cellulare TEXT,
  invia_copia_ordine BOOLEAN DEFAULT FALSE,
  primo_ordine_effettuato BOOLEAN DEFAULT FALSE,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL
);

ALTER TABLE clienti ADD COLUMN IF NOT EXISTS citta TEXT;
ALTER TABLE clienti ADD COLUMN IF NOT EXISTS cap TEXT;
ALTER TABLE clienti ADD COLUMN IF NOT EXISTS frequenza_ordine TEXT;
ALTER TABLE clienti ADD COLUMN IF NOT EXISTS sconto_personalizzato DECIMAL(5,2);
ALTER TABLE clienti ADD COLUMN IF NOT EXISTS email TEXT;
ALTER TABLE clienti ADD COLUMN IF NOT EXISTS cellulare TEXT;
ALTER TABLE clienti ADD COLUMN IF NOT EXISTS invia_copia_ordine BOOLEAN;
ALTER TABLE clienti DROP CONSTRAINT IF EXISTS clienti_frequenza_ordine_check;
ALTER TABLE clienti
ADD CONSTRAINT clienti_frequenza_ordine_check
CHECK (frequenza_ordine IS NULL OR frequenza_ordine IN ('CONTINUATIVO', 'UNICO', 'SPORADICO'));

-- prodotti: (id, nome_prodotto, formato [5L, 0.75L, ecc], prezzo_base, categoria_prodotto)
CREATE TABLE IF NOT EXISTS prodotti (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  nome_prodotto TEXT NOT NULL,
  formato TEXT,
  prezzo_base DECIMAL(10,2) NOT NULL,
  categoria_prodotto TEXT,
  pezzi_per_cartone INTEGER,
  iva_percentuale DECIMAL(5,2) DEFAULT 4,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL
);

ALTER TABLE prodotti ADD COLUMN IF NOT EXISTS pezzi_per_cartone INTEGER;
ALTER TABLE prodotti ADD COLUMN IF NOT EXISTS iva_percentuale DECIMAL(5,2);

-- listini_sconti: (id, categoria_cliente, percentuale_sconto_default)
CREATE TABLE IF NOT EXISTS listini_sconti (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  categoria_cliente TEXT NOT NULL,
  percentuale_sconto_default DECIMAL(5,2) NOT NULL,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL
);

-- ordini: (id, cliente_id, creato_da, data_ordine, stato [IN_PREPARAZIONE, SPEDITO, CONSEGNATO], totale_lordo, totale_netto)
CREATE TABLE IF NOT EXISTS ordini (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  cliente_id UUID REFERENCES clienti(id),
  creato_da UUID REFERENCES profili(id),
  data_ordine TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL,
  stato TEXT CHECK (stato IN ('IN_PREPARAZIONE', 'PRESO_IN_CARICO', 'PREPARATO', 'SPEDITO', 'CONSEGNATO')) DEFAULT 'IN_PREPARAZIONE',
  tipo_ordine TEXT CHECK (tipo_ordine IN ('CONTINUATIVO', 'UNICO', 'SPORADICO')),
  totale_lordo DECIMAL(10,2) NOT NULL,
  totale_netto DECIMAL(10,2) NOT NULL,
  iva_percentuale DECIMAL(5,2),
  totale_iva DECIMAL(10,2),
  totale_finale DECIMAL(10,2),
  corriere TEXT,
  tracking TEXT,
  data_spedizione TIMESTAMP WITH TIME ZONE,
  preso_in_carico_da UUID REFERENCES profili(id),
  preso_in_carico_il TIMESTAMP WITH TIME ZONE,
  preparato_da UUID REFERENCES profili(id),
  preparato_il TIMESTAMP WITH TIME ZONE,
  spedito_da UUID REFERENCES profili(id),
  spedito_il TIMESTAMP WITH TIME ZONE
);

ALTER TABLE ordini ADD COLUMN IF NOT EXISTS tipo_ordine TEXT;
ALTER TABLE ordini ADD COLUMN IF NOT EXISTS iva_percentuale DECIMAL(5,2);
ALTER TABLE ordini ADD COLUMN IF NOT EXISTS totale_iva DECIMAL(10,2);
ALTER TABLE ordini ADD COLUMN IF NOT EXISTS totale_finale DECIMAL(10,2);
ALTER TABLE ordini ADD COLUMN IF NOT EXISTS corriere TEXT;
ALTER TABLE ordini ADD COLUMN IF NOT EXISTS tracking TEXT;
ALTER TABLE ordini ADD COLUMN IF NOT EXISTS data_spedizione TIMESTAMP WITH TIME ZONE;
ALTER TABLE ordini ADD COLUMN IF NOT EXISTS preso_in_carico_da UUID;
ALTER TABLE ordini ADD COLUMN IF NOT EXISTS preso_in_carico_il TIMESTAMP WITH TIME ZONE;
ALTER TABLE ordini ADD COLUMN IF NOT EXISTS preparato_da UUID;
ALTER TABLE ordini ADD COLUMN IF NOT EXISTS preparato_il TIMESTAMP WITH TIME ZONE;
ALTER TABLE ordini ADD COLUMN IF NOT EXISTS spedito_da UUID;
ALTER TABLE ordini ADD COLUMN IF NOT EXISTS spedito_il TIMESTAMP WITH TIME ZONE;
ALTER TABLE ordini DROP CONSTRAINT IF EXISTS ordini_tipo_ordine_check;
ALTER TABLE ordini
ADD CONSTRAINT ordini_tipo_ordine_check
CHECK (tipo_ordine IS NULL OR tipo_ordine IN ('CONTINUATIVO', 'UNICO', 'SPORADICO'));
ALTER TABLE ordini DROP CONSTRAINT IF EXISTS ordini_stato_check;
ALTER TABLE ordini
ADD CONSTRAINT ordini_stato_check
CHECK (stato IN ('IN_PREPARAZIONE', 'PRESO_IN_CARICO', 'PREPARATO', 'SPEDITO', 'CONSEGNATO'));

-- ordine_dettagli: (id, ordine_id, prodotto_id, quantita, prezzo_applicato, sconto_linea)
CREATE TABLE IF NOT EXISTS ordine_dettagli (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  ordine_id UUID REFERENCES ordini(id) ON DELETE CASCADE,
  prodotto_id UUID REFERENCES prodotti(id),
  cartoni INTEGER,
  quantita INTEGER NOT NULL,
  prezzo_applicato DECIMAL(10,2) NOT NULL,
  sconto_linea DECIMAL(5,2) DEFAULT 0,
  iva_percentuale DECIMAL(5,2),
  totale_iva_linea DECIMAL(10,2)
);

ALTER TABLE ordine_dettagli ADD COLUMN IF NOT EXISTS cartoni INTEGER;
ALTER TABLE ordine_dettagli ADD COLUMN IF NOT EXISTS iva_percentuale DECIMAL(5,2);
ALTER TABLE ordine_dettagli ADD COLUMN IF NOT EXISTS totale_iva_linea DECIMAL(10,2);

CREATE TABLE IF NOT EXISTS ordine_spunta (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  ordine_dettaglio_id UUID REFERENCES ordine_dettagli(id) ON DELETE CASCADE,
  spuntato_da UUID REFERENCES profili(id),
  spuntato_il TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL
);

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'ordine_spunta_ordine_dettaglio_id_key'
  ) THEN
    ALTER TABLE public.ordine_spunta
    ADD CONSTRAINT ordine_spunta_ordine_dettaglio_id_key UNIQUE (ordine_dettaglio_id);
  END IF;
END
$$;

CREATE TABLE IF NOT EXISTS sconto_eccezioni (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  ordine_dettaglio_id UUID REFERENCES ordine_dettagli(id) ON DELETE CASCADE,
  creato_da UUID REFERENCES profili(id),
  sconto_precedente DECIMAL(5,2) NOT NULL,
  sconto_applicato DECIMAL(5,2) NOT NULL,
  motivo TEXT,
  creato_il TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL
);

-- RLS Policies
ALTER TABLE profili ENABLE ROW LEVEL SECURITY;
ALTER TABLE clienti ENABLE ROW LEVEL SECURITY;
ALTER TABLE prodotti ENABLE ROW LEVEL SECURITY;
ALTER TABLE listini_sconti ENABLE ROW LEVEL SECURITY;
ALTER TABLE ordini ENABLE ROW LEVEL SECURITY;
ALTER TABLE ordine_dettagli ENABLE ROW LEVEL SECURITY;
ALTER TABLE ordine_spunta ENABLE ROW LEVEL SECURITY;
ALTER TABLE sconto_eccezioni ENABLE ROW LEVEL SECURITY;

DO $$
DECLARE r record;
BEGIN
  FOR r IN
    SELECT schemaname, tablename, policyname
    FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename IN (
        'profili',
        'clienti',
        'prodotti',
        'listini_sconti',
        'ordini',
        'ordine_dettagli',
        'ordine_spunta',
        'sconto_eccezioni'
      )
  LOOP
    EXECUTE format('DROP POLICY IF EXISTS %I ON %I.%I', r.policyname, r.schemaname, r.tablename);
  END LOOP;
END
$$;

DROP POLICY IF EXISTS "Users can read own profile" ON profili;
DROP POLICY IF EXISTS "Admin full access" ON profili;
CREATE POLICY "Users can read own profile" ON profili FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY "Admin can manage profiles" ON profili FOR ALL USING (public.is_admin()) WITH CHECK (public.is_admin());
CREATE POLICY "Bootstrap first profile" ON profili
FOR INSERT
WITH CHECK (
  NOT EXISTS (SELECT 1 FROM public.profili)
  AND user_id = auth.uid()
  AND ruolo = 'ADMIN'
);

DROP POLICY IF EXISTS "Authenticated users can read clients" ON clienti;
DROP POLICY IF EXISTS "Admin can manage clients" ON clienti;
CREATE POLICY "Authenticated users can read clients" ON clienti FOR SELECT TO authenticated USING (true);
CREATE POLICY "Admin can manage clients" ON clienti FOR ALL USING (public.is_admin()) WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "Authenticated users can read products" ON prodotti;
DROP POLICY IF EXISTS "Admin can manage products" ON prodotti;
CREATE POLICY "Authenticated users can read products" ON prodotti FOR SELECT TO authenticated USING (true);
CREATE POLICY "Admin can manage products" ON prodotti FOR ALL USING (public.is_admin()) WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "Admin can manage listini" ON listini_sconti;
DROP POLICY IF EXISTS "Authenticated users can read listini" ON listini_sconti;
CREATE POLICY "Authenticated users can read listini" ON listini_sconti FOR SELECT TO authenticated USING (true);
CREATE POLICY "Admin can manage listini" ON listini_sconti FOR ALL USING (public.is_admin()) WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "Warehouse can read and update orders" ON ordini;
DROP POLICY IF EXISTS "Sales can read orders" ON ordini;
DROP POLICY IF EXISTS "Sales can create orders" ON ordini;
DROP POLICY IF EXISTS "Warehouse can update orders" ON ordini;
DROP POLICY IF EXISTS "Warehouse can read orders" ON ordini;
DROP POLICY IF EXISTS "Warehouse can read in-preparazione" ON ordini;
DROP POLICY IF EXISTS "Office can read orders" ON ordini;

CREATE POLICY "Sales and Admin can read orders" ON ordini FOR SELECT USING (public.is_admin() OR public.is_sales());
CREATE POLICY "Warehouse can read orders" ON ordini FOR SELECT USING (public.is_admin() OR public.is_warehouse());
CREATE POLICY "Office can read orders" ON ordini FOR SELECT USING (public.is_admin() OR public.is_office());
CREATE POLICY "Sales can create orders" ON ordini FOR INSERT WITH CHECK ((public.is_sales() OR public.is_admin()) AND creato_da = public.current_profile_id());
CREATE POLICY "Warehouse can update orders" ON ordini FOR UPDATE USING (public.is_admin() OR public.is_warehouse()) WITH CHECK (public.is_admin() OR public.is_warehouse());

DROP POLICY IF EXISTS "Sales can manage order details" ON ordine_dettagli;
DROP POLICY IF EXISTS "Warehouse can read order details" ON ordine_dettagli;
DROP POLICY IF EXISTS "Office can read order details" ON ordine_dettagli;
CREATE POLICY "Sales can manage order details" ON ordine_dettagli
FOR ALL
USING (
  public.is_admin()
  OR (
    public.is_sales()
    AND EXISTS (SELECT 1 FROM ordini o WHERE o.id = ordine_dettagli.ordine_id AND o.creato_da = public.current_profile_id())
  )
)
WITH CHECK (
  public.is_admin()
  OR (
    public.is_sales()
    AND EXISTS (SELECT 1 FROM ordini o WHERE o.id = ordine_dettagli.ordine_id AND o.creato_da = public.current_profile_id())
  )
);

CREATE POLICY "Warehouse can read order details" ON ordine_dettagli
FOR SELECT
USING (
  public.is_admin()
  OR (
    public.is_warehouse()
    AND EXISTS (SELECT 1 FROM ordini o WHERE o.id = ordine_dettagli.ordine_id)
  )
);

CREATE POLICY "Office can read order details" ON ordine_dettagli
FOR SELECT
USING (public.is_admin() OR public.is_office());

DROP POLICY IF EXISTS "Warehouse can create spunta" ON ordine_spunta;
DROP POLICY IF EXISTS "Warehouse can read spunta" ON ordine_spunta;
DROP POLICY IF EXISTS "Warehouse can delete spunta" ON ordine_spunta;
CREATE POLICY "Warehouse can read spunta" ON ordine_spunta FOR SELECT USING (public.is_admin() OR public.is_warehouse());
CREATE POLICY "Warehouse can create spunta" ON ordine_spunta FOR INSERT WITH CHECK ((public.is_admin() OR public.is_warehouse()) AND spuntato_da = public.current_profile_id());
CREATE POLICY "Warehouse can delete spunta" ON ordine_spunta
FOR DELETE
USING (
  public.is_admin()
  OR (public.is_warehouse() AND spuntato_da = public.current_profile_id())
);

DROP POLICY IF EXISTS "Admin can read sconto eccezioni" ON sconto_eccezioni;
DROP POLICY IF EXISTS "Sales can create sconto eccezioni" ON sconto_eccezioni;
CREATE POLICY "Admin can read sconto eccezioni" ON sconto_eccezioni FOR SELECT USING (public.is_admin() OR public.is_sales());
CREATE POLICY "Sales can create sconto eccezioni" ON sconto_eccezioni FOR INSERT WITH CHECK ((public.is_admin() OR public.is_sales()) AND creato_da = public.current_profile_id());

CREATE OR REPLACE FUNCTION public.mark_cliente_primo_ordine()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  UPDATE public.clienti
  SET primo_ordine_effettuato = TRUE
  WHERE id = NEW.cliente_id AND primo_ordine_effettuato = FALSE;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_mark_cliente_primo_ordine ON public.ordini;
CREATE TRIGGER trg_mark_cliente_primo_ordine
AFTER INSERT ON public.ordini
FOR EACH ROW
EXECUTE FUNCTION public.mark_cliente_primo_ordine();
