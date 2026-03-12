require('dotenv').config();
const { Client, LocalAuth } = require('whatsapp-web.js');
const { createClient } = require('@supabase/supabase-js');

const supabase = createClient(
    process.env.SUPABASE_URL,
    process.env.SUPABASE_KEY
);

const client = new Client({
    authStrategy: new LocalAuth(),
    puppeteer: {
        headless: true,
        args: ['--no-sandbox', '--disable-setuid-sandbox']
    }
});

client.on('ready', async () => {
    console.log('✅ WhatsApp Pronto. Analisando conversas...');
    
    try {
        const eightHoursAgo = Date.now() - (8 * 60 * 60 * 1000);
        const chats = await client.getChats();
        
        console.log(`Total de chats no histórico: ${chats.length}`);

        const recentChats = chats.filter(chat => {
            const lastMsg = chat.lastMessage;
            return lastMsg && (lastMsg.timestamp * 1000) > eightHoursAgo;
        });

        console.log(`🔍 Chats com atividade nas últimas 8h: ${recentChats.length}`);

        const activeNumbers = recentChats.map(chat => {
            // Pega o número do nome se for formato de telefone ou do ID
            let num = '';
            if (chat.id.server === 'c.us') {
                num = chat.id.user;
            } else if (chat.id.server === 'lid') {
                // Para LIDs, tentamos pegar o número formatado no nome do chat
                // Geralmente salvos como "+55 31 3283-3453"
                num = chat.name ? chat.name.replace(/\D/g, '') : '';
            }
            return num;
        }).filter(n => n.length >= 8);

        console.log(`Total de números processados: ${activeNumbers.length}`);

        const { data: leads, error } = await supabase
            .from('leads_cenografia')
            .select('id, telefone');

        if (error) throw error;

        let matchCount = 0;
        let processedLeads = 0;

        for (const lead of leads) {
            processedLeads++;
            if (!lead.telefone || lead.telefone === 'Não encontrado') {
                 await supabase.from('leads_cenografia').update({ is_whatsapp: false }).eq('id', lead.id);
                 continue;
            }

            const cleanTelefone = lead.telefone.replace(/\D/g, '');
            
            const isMatch = activeNumbers.some(num => {
                const cleanNum = num.replace(/\D/g, '');
                return cleanNum.endsWith(cleanTelefone) || cleanTelefone.endsWith(cleanNum);
            });

            if (isMatch) {
                console.log(`✨ Match: ${lead.telefone}`);
                await supabase.from('leads_cenografia').update({ is_whatsapp: true }).eq('id', lead.id);
                matchCount++;
            } else {
                await supabase.from('leads_cenografia').update({ is_whatsapp: false }).eq('id', lead.id);
            }
        }

        console.log(`✅ Sincronização concluída! ${matchCount}/${processedLeads} leads marcados como true.`);
        process.exit(0);

    } catch (err) {
        console.error("❌ Erro:", err);
        process.exit(1);
    }
});

client.initialize();
setTimeout(() => { console.log("Timeout"); process.exit(1); }, 300000);
