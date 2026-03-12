require('dotenv').config();
const { createClient } = require('@supabase/supabase-js');

const supabase = createClient(
    process.env.SUPABASE_URL,
    process.env.SUPABASE_KEY
);

async function clearTable() {
    console.log("🗑️ Apagando todos os leads de leads_gerais...");
    const { error } = await supabase.from('leads_gerais').delete().gt('created_at', '2000-01-01');
    if (error) {
        console.error("❌ Erro ao apagar:", error.message);
    } else {
        console.log("✅ Tabela limpa com sucesso!");
    }
    process.exit(0);
}

clearTable();
