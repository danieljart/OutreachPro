require('dotenv').config();
const { createClient } = require('@supabase/supabase-js');

const supabase = createClient(
    process.env.SUPABASE_URL,
    process.env.SUPABASE_KEY
);

async function migrate() {
    console.log("🚀 Iniciando migração de schema...");

    // Adicionar colunas faltantes em leads_cenografia
    // Nota: Como o Supabase JS não permite ALTER TABLE direto, usaríamos SQL Editor 
    // ou uma rota RPC se houvesse. Vou tentar usar o supabase-mcp-server se ele colaborar,
    // ou instruir o usuário se eu não conseguir rodar SQL direto.

    // Na verdade, vou tentar usar o supabase-mcp-server apply_migration de novo.
}
migrate();
