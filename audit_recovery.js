const { createClient } = require('@supabase/supabase-js');
const fs = require('fs');
const path = require('path');

const supabase = createClient(
    process.env.SUPABASE_URL,
    process.env.SUPABASE_KEY
);

async function runAuditAndRecovery(waClient, campaignConfig) {
    const auditLogPath = path.join(__dirname, 'audit_recovery_log.txt');
    const log = (msg) => {
        const line = `[${new Date().toLocaleString()}] ${msg}`;
        console.log(line);
        fs.appendFileSync(auditLogPath, line + '\n');
    };

    log('🧐 INICIANDO MISSÃO DE AUDITORIA E RECUPERAÇÃO...');

    try {
        const { tableName, niche } = campaignConfig;
        const realTable = tableName || 'leads_gerais';

        // 1. Puxar leads da base
        log(`📂 Buscando leads de "${niche || 'Geral'}" na tabela ${realTable}...`);
        let query = supabase.from(realTable).select('*').eq('is_whatsapp', true);
        if (niche) query = query.eq('nicho', niche);
        
        const { data: dbLeads, error: dbError } = await query;
        if (dbError) throw new Error(`Erro ao buscar leads: ${dbError.message}`);
        log(`✅ ${dbLeads.length} leads identificados para auditoria.`);

        // 2. Puxar conversas do WhatsApp (desde 11/03 23:55)
        log('📱 Sincronizando conversas do WhatsApp (desde 11/03 23:55)...');
        const chats = await waClient.getChats();
        const cutoffTimestamp = new Date('2026-03-11T23:55:00').getTime() / 1000;

        // Filtrar apenas chats privados (sem grupos) com mensagens após o timestamp
        const recentChats = chats.filter(chat => {
            if (chat.isGroup) return false;
            return chat.timestamp >= cutoffTimestamp;
        });

        // Extrair números limpos dos chats recentes
        const reachedNumbers = new Set(recentChats.map(chat => chat.id.user));
        log(`✅ ${reachedNumbers.size} conversas únicas encontradas no período.`);

        // 3. Comparação
        const missingLeads = dbLeads.filter(lead => {
            if (!lead.telefone) return false;
            const cleanPhone = lead.telefone.replace(/\D/g, '');
            // Verifica se o número (ou variações como com/sem 55) está no Set
            return !reachedNumbers.has(cleanPhone) && 
                   !reachedNumbers.has(cleanPhone.replace(/^55/, '')) &&
                   !reachedNumbers.has('55' + cleanPhone);
        });

        log(`📊 Resultado da Auditoria: ${missingLeads.length} leads sem conversa registrada.`);

        if (missingLeads.length === 0) {
            log('✨ TUDO CERTO! Todos os leads foram alcançados. Missão cumprida.');
            return;
        }

        // 4. Recuperação (Envio Manual-Style)
        log(`🚀 Iniciando RECUPERAÇÃO de ${missingLeads.length} leads...`);
        for (let i = 0; i < missingLeads.length; i++) {
            const lead = missingLeads[i];
            const phone = lead.telefone.replace(/\D/g, '');
            const chatId = phone.includes('@c.us') ? phone : `${phone}@c.us`;

            log(`[${i+1}/${missingLeads.length}] Re-enviando para ${lead.nome || phone}...`);
            
            // Usar a mesma mensagem da campanha (ou Variante A por padrão)
            const message = campaignConfig.waMessage || "Olá! Te mandei uma mensagem antes mas acho que não chegou. Tudo bem?";

            try {
                await waClient.sendMessage(chatId, message.replace(/\\n/g, '\n'));
                log(`✅ Sucesso: ${phone}`);
                
                // Pequeno delay para simular humano e evitar bloqueios
                await new Promise(r => setTimeout(r, 15000 + Math.random() * 10000));
            } catch (err) {
                log(`❌ Falha ao re-enviar para ${phone}: ${err.message}`);
            }
        }

        log('🏁 MISSÃO DE RECUPERAÇÃO FINALIZADA.');

    } catch (e) {
        log(`🛑 ERRO CRÍTICO NA AUDITORIA: ${e.message}`);
    }
}

module.exports = { runAuditAndRecovery };
