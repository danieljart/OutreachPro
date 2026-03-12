require('dotenv').config();
const fs = require('fs');
const path = require('path');
const nodemailer = require('nodemailer');
const { createClient } = require('@supabase/supabase-js');
const { runAuditAndRecovery } = require('./audit_recovery');

const PORTFOLIO_URL = "https://danieljardim3d.netlify.app/";

const supabase = createClient(
    process.env.SUPABASE_URL,
    process.env.SUPABASE_KEY
);

let isRunning = false;
let isPaused = false;
let currentCampaign = null;
let waClient = null;
const HISTORY_FILE = 'campaign_history.json';

// Cache para saber se as colunas existem (evita erros no Supabase)
let hasWaColumn = null;
let hasEmailColumn = null;

function saveHistory() {
    if (!currentCampaign) return;
    let history = [];
    const historyPath = path.join(__dirname, HISTORY_FILE);
    if (fs.existsSync(historyPath)) {
        try { history = JSON.parse(fs.readFileSync(historyPath, 'utf8')); } catch (e) { }
    }
    const idx = history.findIndex(c => c.id === currentCampaign.id);
    if (idx >= 0) { history[idx] = currentCampaign; } else { history.push(currentCampaign); }
    fs.writeFileSync(historyPath, JSON.stringify(history, null, 2));
}

function writeStatus(action, timeRemaining = null, type = 'email') {
    let currentStatus = { action: 'Aguardando', timeRemaining: null };
    const statusPath = path.join(__dirname, 'status.json');
    if (fs.existsSync(statusPath)) {
        try { currentStatus = JSON.parse(fs.readFileSync(statusPath, 'utf8')); } catch (e) { }
    }

    if (type === 'email') {
        currentStatus.emailAction = action;
        currentStatus.emailTimeRemaining = timeRemaining;
    } else {
        currentStatus.waAction = action;
        currentStatus.waTimeRemaining = timeRemaining;
    }
    fs.writeFileSync(statusPath, JSON.stringify(currentStatus));
}

function writeLog(line) {
    const logPath = path.join(__dirname, 'session_logs.txt');
    fs.appendFileSync(logPath, line + '\n');
    console.log(line);
    if (currentCampaign) {
        currentCampaign.logs.push(line);
        if (currentCampaign.logs.length > 500) currentCampaign.logs.shift();
        saveHistory();
    }
}

async function updateLead(tableName, id, updates) {
    let realTable = tableName || 'leads_gerais';
    if (tableName && tableName.startsWith('leads_gerais_')) {
        realTable = 'leads_gerais';
    }
    
    const { error } = await supabase.from(realTable).update(updates).eq('id', id);
    if (error) {
        const msg = error.message.toLowerCase();
        if (msg.includes('column') && (msg.includes('not exist') || msg.includes('find'))) {
            let fallbackStatus = 'processado';
            if (updates.wa_enviado && updates.email_enviado) fallbackStatus = 'sucesso';
            else if (updates.wa_enviado) fallbackStatus = 'wa_enviado';
            else if (updates.email_enviado) fallbackStatus = 'email_enviado';

            await supabase.from(realTable).update({ status_venda: fallbackStatus }).eq('id', id);
        } else {
            writeLog(`⚠️ Erro ao atualizar lead ${id}: ${error.message}`);
        }
    }
}

async function delay(ms, type = 'email') {
    const endTime = Date.now() + ms;
    while (Date.now() < endTime) {
        if (!isRunning) break;
        const remaining = Math.round((endTime - Date.now()) / 1000);
        writeStatus(`Delay de Segurança...`, remaining, type);
        await new Promise(r => setTimeout(r, 1000));
    }
    writeStatus(`Pronto.`, null, type);
}

async function sendWhatsApp(telefone, message) {
    try {
        if (!waClient) throw new Error("WhatsApp não conectado");
        let cleaned = telefone.replace(/\D/g, '');
        if (cleaned.length >= 10 && !cleaned.startsWith('55')) cleaned = '55' + cleaned;
        const numberId = await waClient.getNumberId(cleaned);
        if (numberId) {
            await waClient.sendMessage(numberId._serialized, message);
            return { success: true };
        } else {
            return { success: false, error: "Não registrado" };
        }
    } catch (err) {
        return { success: false, error: err.message };
    }
}

async function sendEmail(to, subject, body) {
    try {
        const transporter = nodemailer.createTransport({
            service: 'gmail',
            auth: { user: process.env.EMAIL_USER, pass: process.env.EMAIL_PASS }
        });
        await transporter.sendMail({
            from: process.env.EMAIL_USER,
            to,
            subject,
            text: body
        });
        return { success: true };
    } catch (err) {
        return { success: false, error: err.message };
    }
}

async function startCampaign(whatsappClient, config) {
    if (isRunning) return;
    isRunning = true;
    waClient = whatsappClient;
    const tableName = config.tableName || 'leads_cenografia';

    let realTable = tableName;
    let originalNiche = null;

    if (tableName.startsWith('leads_gerais_')) {
        realTable = 'leads_gerais';
        try {
            const { data: hists } = await supabase.from('scraping_history').select('niche').eq('table_name', tableName).limit(1);
            if (hists && hists.length > 0) originalNiche = hists[0].niche;
        } catch(e) {}
    }

    currentCampaign = {
        id: Date.now().toString(),
        startDate: new Date().toISOString(),
        config,
        totalSent: 0,
        emailSent: 0,
        waSent: 0,
        errors: 0,
        logs: [],
        status: 'Running'
    };
    saveHistory();

    writeLog(`🚀 CAMPANHA INICIADA (MOTORES EM PARALELO ATIVADOS)`);
    writeLog(`📊 Config: Email=${config.sendEmail}, WA=${config.sendWa}, Tabela=${realTable}`);

    const engines = [];
    if (config.sendWa) engines.push(whatsappEngine(config, realTable, originalNiche));
    if (config.sendEmail) engines.push(emailEngine(config, realTable, originalNiche));

    await Promise.all(engines);

    isRunning = false;
    if (currentCampaign) {
        currentCampaign.status = 'Completed';
        saveHistory();
    }
    writeLog(`🏁 Campanha Finalizada.`);

    if (config.sendWa) {
        runAuditAndRecovery(waClient, config);
    }
}

async function whatsappEngine(config, realTable, niche) {
    writeLog("📱 Motor de WhatsApp iniciado.");
    while (isRunning) {
        if (isPaused) {
            writeStatus('Pausado', null, 'wa');
            await new Promise(r => setTimeout(r, 2000));
            continue;
        }

        // Detectar se as colunas existem (apenas na primeira vez)
        if (hasWaColumn === null) {
            const { data: test } = await supabase.from(realTable).select('wa_enviado').limit(1);
            hasWaColumn = (test !== null);
        }

        let query = supabase.from(realTable).select('*')
            .eq('is_whatsapp', true)
            .neq('status_venda', 'sucesso')
            .not('status_venda', 'like', '%wa_enviado%');
        
        if (hasWaColumn) {
            query = query.or('wa_enviado.is.null,wa_enviado.eq.false');
        }

        if (realTable === 'leads_gerais' && niche) query = query.eq('nicho', niche);

        // Batch reduzido para WPP (padrão mais humano)
        const { data: leads, error } = await query.order('id', { ascending: true }).limit(50);

        if (error || !leads || leads.length === 0) {
            if (error) writeLog(`❌ WA Query Erro: ${error.message}`);
            else writeLog("📱 WhatsApp: Todos os leads processados.");
            break;
        }

        for (const lead of leads) {
            if (!isRunning) break;
            if (isPaused) break; // Sai do loop interno de leads para re-checar no while principal

            const variant = config.isABTest ? (Math.random() > 0.5 ? 'A' : 'B') : 'A';
            const message = (variant === 'A' ? config.waMessage : (config.waMessageB || config.waMessage)) || '';
            const finalMessage = message
                .replace(/\\n/g, '\n')
                .replace(/{{nome}}/g, lead.nome || 'cliente')
                .replace(/{{cidade}}/g, lead.cidade || '');

            writeStatus(`Enviando WA: ${lead.nome}`, null, 'wa');
            
            // Portão de Proteção: Só envia se estiver conectado
            let state = 'DISCONNECTED';
            try { state = await waClient.getState(); } catch(e) {}
            
            if (state !== 'CONNECTED') {
                writeLog(`⏳ WA Aguardando Conexão: ${lead.nome}`);
                writeStatus('Aguardando Conexão WA...', null, 'wa');
                await new Promise(r => setTimeout(r, 5000));
                continue; // Tenta o mesmo lead novamente
            }

            // Simular Digitação (Humanização)
            try {
                const chatId = lead.telefone.includes('@c.us') ? lead.telefone : `${lead.telefone}@c.us`;
                const chat = await waClient.getChatById(chatId);
                await chat.sendStateTyping();
                await new Promise(r => setTimeout(r, Math.floor(Math.random() * 3000) + 2000)); // Digita por 2-5s
            } catch (e) {
                // Se falhar a simulação (chat novo), segue o jogo
            }

            const res = await sendWhatsApp(lead.telefone, finalMessage);
            
            if (res.success) {
                currentCampaign.waSent++;
                currentCampaign.totalSent++;
                writeLog(`✅ WA OK: ${lead.nome}`);
                await updateLead(config.tableName, lead.id, { wa_enviado: true });
            } else {
                currentCampaign.errors++;
                writeLog(`❌ WA Erro: ${lead.nome} - ${res.error}`);
                // Se o erro for WidFactory, o cliente provavelmente não está 100% pronto
                if (res.error && res.error.includes('WidFactory')) {
                    writeLog(`⚠️ Erro interno do WhatsApp detectado. Aguardando estabilização...`);
                    await new Promise(r => setTimeout(r, 5000));
                }
            }
            
            saveHistory();
            // Delay Humano: 30 a 90 segundos entre mensagens
            await delay(Math.floor(Math.random() * 60000) + 30000, 'wa');
        }
    }
}

async function emailEngine(config, realTable, niche) {
    writeLog("📧 Motor de E-mail iniciado.");
    while (isRunning) {
        if (isPaused) {
            writeStatus('Pausado', null, 'email');
            await new Promise(r => setTimeout(r, 2000));
            continue;
        }

        // Detectar se as colunas existem (apenas na primeira vez)
        if (hasEmailColumn === null) {
            const { data: test } = await supabase.from(realTable).select('email_enviado').limit(1);
            hasEmailColumn = (test !== null);
        }

        let query = supabase.from(realTable).select('*')
            .not('email', 'is', null)
            .neq('email', 'Não encontrado')
            .neq('status_venda', 'sucesso')
            .not('status_venda', 'like', '%email_enviado%');

        if (hasEmailColumn) {
            query = query.or('email_enviado.is.null,email_enviado.eq.false');
        }

        if (realTable === 'leads_gerais' && niche) query = query.eq('nicho', niche);

        const { data: leads, error } = await query.order('id', { ascending: true }).limit(500);

        if (error || !leads || leads.length === 0) {
            if (error) writeLog(`❌ Email Query Erro: ${error.message}`);
            else writeLog("📧 E-mail: Todos os leads processados.");
            break;
        }

        for (const lead of leads) {
            if (!isRunning) break;
            if (isPaused) break; // Sai do loop interno de leads para re-checar no while principal

            const variant = config.isABTest ? (Math.random() > 0.5 ? 'A' : 'B') : 'A';
            const subject = (variant === 'A' ? config.emailSubject : (config.emailSubjectB || config.emailSubject))
                .replace(/{{nome}}/g, lead.nome || 'cliente')
                .replace(/{{cidade}}/g, lead.cidade || '');
            const body = (variant === 'A' ? config.emailBody : (config.emailBodyB || config.emailBody)) || '';
            const finalBody = body
                .replace(/\\n/g, '\n')
                .replace(/{{nome}}/g, lead.nome || 'cliente')
                .replace(/{{cidade}}/g, lead.cidade || '');

            writeStatus(`Enviando Email: ${lead.nome}`, null, 'email');
            const res = await sendEmail(lead.email, subject, finalBody);
            
            if (res.success) {
                currentCampaign.emailSent++;
                currentCampaign.totalSent++;
                writeLog(`✅ Email OK: ${lead.nome}`);
                await updateLead(config.tableName, lead.id, { email_enviado: true });
            } else {
                currentCampaign.errors++;
                writeLog(`❌ Email Erro: ${lead.nome} - ${res.error}`);
            }

            saveHistory();
            // E-mail é super rápido agora
            await new Promise(r => setTimeout(r, 500)); 
        }
    }
}

function stopCampaign() {
    isRunning = false;
    isPaused = false;
    hasWaColumn = null; // Reseta detecção para próxima campanha
    hasEmailColumn = null;
    if (currentCampaign) {
        currentCampaign.status = 'Stopped';
        saveHistory();
    }
    writeLog("🛑 Campanha parada pelo usuário.");
}

function setPaused(paused) {
    if (!isRunning) return;
    isPaused = paused;
    writeLog(isPaused ? "⏸️ Campanha pausada." : "▶️ Campanha retomada.");
}

function getOutreachStatus() {
    return { isRunning, isPaused };
}

module.exports = { startCampaign, stopCampaign, setPaused, getOutreachStatus };
