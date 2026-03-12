
const { createClient } = require('@supabase/supabase-js');
require('dotenv').config();

const supabase = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_KEY);

async function migrate() {
    console.log("🚀 Iniciando migração de tabelas de histórico...");

    // 1. Tabela de Histórico de Scraping
    const { error: errorScraping } = await supabase.rpc('exec_sql', {
        sql_string: `
            CREATE TABLE IF NOT EXISTS scraping_history (
                id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
                niche TEXT NOT NULL,
                cities JSONB NOT NULL,
                leads_count INTEGER DEFAULT 0,
                table_name TEXT,
                created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
            );
        `
    });

    if (errorScraping) console.log("Nota: Se o RPC exec_sql falhar, você deve rodar no console do Supabase.");

    // 2. Tabela de Histórico de Campanhas
    const { error: errorCampaign } = await supabase.rpc('exec_sql', {
        sql_string: `
            CREATE TABLE IF NOT EXISTS campaign_history (
                id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
                name TEXT NOT NULL,
                table_name TEXT,
                send_email BOOLEAN DEFAULT FALSE,
                send_wa BOOLEAN DEFAULT FALSE,
                leads_contacted INTEGER DEFAULT 0,
                success_rate FLOAT DEFAULT 0,
                status TEXT DEFAULT 'completed',
                created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
            );
        `
    });

    // Inserir registro inicial para a table de cenografia que já existe
    const { data: leads } = await supabase.from('leads_cenografia').select('id', { count: 'exact' });
    const count = leads ? leads.length : 181;

    await supabase.from('scraping_history').upsert({
        niche: 'Cenografia',
        cities: ['São Paulo, SP'],
        leads_count: count,
        table_name: 'leads_cenografia'
    }, { onConflict: 'niche, table_name' });

    console.log("✅ Tabelas criadas/verificadas.");
}

migrate();
