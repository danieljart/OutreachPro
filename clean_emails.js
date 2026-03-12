require('dotenv').config();
const { createClient } = require('@supabase/supabase-js');

const supabase = createClient(
    process.env.SUPABASE_URL,
    process.env.SUPABASE_KEY
);

async function cleanEmails() {
    console.log("🧹 Atualizando email_enviado para 'Não encontrado'...");
    
    try {
        // Busca leads onde o email é 'Não encontrado'
        const { data: leads, error } = await supabase
            .from('leads_cenografia')
            .select('id, email')
            .eq('email', 'Não encontrado');

        if (error) throw error;

        console.log(`🔍 Encontrados ${leads.length} leads sem email.`);

        let count = 0;
        for (const lead of leads) {
            const { error: upError } = await supabase
                .from('leads_cenografia')
                .update({ email_enviado: false })
                .eq('id', lead.id);
            
            if (!upError) count++;
            else console.error(`Erro no lead ${lead.id}:`, upError.message);
        }

        console.log(`✅ Concluído. ${count} leads atualizados.`);
        process.exit(0);
    } catch (err) {
        console.error("❌ Erro:", err);
        process.exit(1);
    }
}

cleanEmails();
