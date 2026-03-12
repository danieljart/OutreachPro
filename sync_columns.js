require('dotenv').config();
const { createClient } = require('@supabase/supabase-js');

const supabase = createClient(
    process.env.SUPABASE_URL,
    process.env.SUPABASE_KEY
);

async function syncColumns() {
    console.log("🔄 Sincronizando wa_enviado com is_whatsapp...");
    
    try {
        const { data: leads, error } = await supabase
            .from('leads_cenografia')
            .select('id, is_whatsapp');

        if (error) throw error;

        let count = 0;
        for (const lead of leads) {
            const { error: upError } = await supabase
                .from('leads_cenografia')
                .update({ wa_enviado: !!lead.is_whatsapp })
                .eq('id', lead.id);
            
            if (!upError) count++;
            else console.error(`Erro no lead ${lead.id}:`, upError.message);
        }

        console.log(`✅ Sincronização concluída para ${count} leads.`);
        process.exit(0);
    } catch (err) {
        console.error("❌ Erro:", err);
        process.exit(1);
    }
}

syncColumns();
