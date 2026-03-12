CREATE TABLE IF NOT EXISTS scraping_history (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    niche TEXT NOT NULL,
    cities JSONB NOT NULL,
    leads_count INTEGER DEFAULT 0,
    table_name TEXT,
    status TEXT DEFAULT 'completed',
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS campaign_history (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    name TEXT NOT NULL,
    table_name TEXT,
    send_email BOOLEAN DEFAULT FALSE,
    send_wa BOOLEAN DEFAULT FALSE,
    is_ab_test BOOLEAN DEFAULT FALSE,
    wa_message TEXT,
    email_subject TEXT,
    email_body TEXT,
    status TEXT DEFAULT 'completed',
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Inserir o primeiro registro para a base leads_cenografia que você já tem
INSERT INTO scraping_history (niche, cities, leads_count, table_name, status)
VALUES ('Cenografia', '["São Paulo, SP"]', 181, 'leads_cenografia', 'completed')
ON CONFLICT DO NOTHING;
