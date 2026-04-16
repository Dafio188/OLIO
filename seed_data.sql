-- 1. Inserimento Prodotti di Esempio
INSERT INTO prodotti (nome_prodotto, formato, prezzo_base, categoria_prodotto) VALUES
('Olio Coratina Extra Vergine', '5L', 65.00, 'Latta'),
('Olio Coratina Extra Vergine', '0.75L', 12.50, 'Bottiglia'),
('Olio Peranzana', '5L', 70.00, 'Latta'),
('Olio Peranzana', '0.75L', 14.00, 'Bottiglia'),
('Olive Bella di Cerignola', '1kg', 8.50, 'Vaso');

-- 2. Inserimento Clienti di Esempio
INSERT INTO clienti (ragione_sociale, p_iva, categoria, lat, lng, indirizzo, primo_ordine_effettuato) VALUES
('Ristorante Da Mario', '12345678901', 'RISTORANTE', 41.1171, 16.8719, 'Via Roma 1, Bari', false),
('Gastronomia Deliziosa', '98765432109', 'NEGOZIO', 41.1256, 16.8622, 'Corso Cavour 10, Bari', true),
('Grossista Alimentari Sud', '11223344556', 'GROSSISTA', 41.1085, 16.8850, 'Zona Industriale, Modugno', false);

-- 3. Inserimento Listini Sconti Default
INSERT INTO listini_sconti (categoria_cliente, percentuale_sconto_default) VALUES
('NEGOZIO', 5.00),
('RISTORANTE', 10.00),
('GROSSISTA', 20.00);

-- NOTA: Per creare il tuo utente ADMIN:
-- 1. Registrati nell'app o crea un utente in Supabase Auth (Authentication -> Users).
-- 2. Copia il suo "User ID".
-- 3. Esegui questa query sostituendo 'IL_TUO_USER_ID' e 'IL_TUO_NOME':
-- INSERT INTO profili (user_id, ruolo, nome) VALUES ('IL_TUO_USER_ID', 'ADMIN', 'IL_TUO_NOME');
