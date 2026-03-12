console.log('--- EXECUTANDO SERVER.JS ---');
require('dotenv').config();
const express = require('express');
const { createClient } = require('@supabase/supabase-js');
const path = require('path');
const fs = require('fs');
const { Client, LocalAuth } = require('whatsapp-web.js');
const SupabaseStore = require('./supabase_store');
const qrcode = require('qrcode');

const cors = require('cors');

const app = express();
const PORT = process.env.PORT || 8080;

app.use(cors());
app.use(express.json());

// Log de todas as requisições para depuração
app.use((req, res, next) => {
    console.log(`[${new Date().toLocaleTimeString()}] ${req.method} ${req.url}`);
    next();
});

app.use(express.static(path.join(__dirname, 'public')));

// Supabase
const supabase = createClient(
    process.env.SUPABASE_URL,
    process.env.SUPABASE_KEY
);

// ==========================================
// ESTADO DO APLICATIVO E WHATSAPP
// ==========================================
let waClient = null;
let isWaReady = false;
let latestQrUrl = null;

const LOG_FILE = path.join(__dirname, 'session_logs.txt');

function writeLog(line) {
    const time = new Date().toLocaleTimeString();
    const entry = `[${time}] ${line}`;
    fs.appendFileSync(LOG_FILE, entry + '\n');
    console.log(entry);
}

// Inicializar logs
if (!fs.existsSync(LOG_FILE)) {
    fs.writeFileSync(LOG_FILE, `[${new Date().toLocaleTimeString()}] 📜 Sistema de Outreach Inicializado.\n`);
} else {
    writeLog("--- Reinicialização do Servidor ---");
}

function initWhatsApp() {
    writeLog('🚀 Iniciando inicialização do WhatsApp com LocalAuth...');
    if (waClient) {
        writeLog('♻️ Destruindo instância anterior do cliente...');
        waClient.destroy();
    }
    isWaReady = false;
    latestQrUrl = null;

    const store = new SupabaseStore(supabase);

    waClient = new Client({
        authStrategy: new LocalAuth(),
        puppeteer: {
            // No Windows, deixamos undefined para usar o Chrome/Edge padrão ou o que o puppeteer baixou
            executablePath: process.env.PUPPETEER_EXECUTABLE_PATH || (process.platform === 'win32' ? undefined : '/usr/bin/chromium'),
            headless: 'new',
            args: [
                '--no-sandbox', 
                '--disable-setuid-sandbox', 
                '--disable-extensions', 
                '--disable-gpu', 
                '--disable-dev-shm-usage',
                '--no-first-run',
                '--no-default-browser-check'
            ]
        }
    });

    waClient.on('qr', async (qr) => {
        writeLog('📱 NOVO QR CODE GERADO. Exibindo no Painel...');
        try {
            latestQrUrl = await qrcode.toDataURL(qr);
            writeLog('✅ QR Code convertido para DataURL com sucesso.');
        } catch (err) {
            writeLog(`❌ Erro ao converter QR Code: ${err.message}`);
        }
    });

    waClient.on('ready', () => {
        writeLog('✅ WhatsApp conectado e pronto!');
        isWaReady = true;
        latestQrUrl = null; 
    });

    waClient.on('authenticated', () => {
        writeLog('🔓 WhatsApp Autenticado com sucesso.');
    });

    waClient.on('auth_failure', (msg) => {
        writeLog(`⚠️ Falha na autenticação do WhatsApp: ${msg}`);
    });

    waClient.on('disconnected', (reason) => {
        console.log('🔴 WhatsApp Desconectado:', reason);
        isWaReady = false;
    });

    try {
        waClient.initialize();
    } catch (e) {
        console.error("Erro ao inicializar WPP", e);
    }
}

// Iniciar whatsapp na subida do server (tentará usar sessão salva localmente via LocalAuth)
// initWhatsApp(); 

// ==========================================
// HELPER PARA O .ENV
// ==========================================
function updateEnv(key, value) {
    const envPath = path.join(__dirname, '.env');
    let envContent = '';
    if (fs.existsSync(envPath)) {
        envContent = fs.readFileSync(envPath, 'utf8');
    }
    const regex = new RegExp(`^${key}=.*$`, 'm');
    if (regex.test(envContent)) {
        envContent = envContent.replace(regex, `${key}=${value}`);
    } else {
        envContent += `\n${key}=${value}`;
    }
    fs.writeFileSync(envPath, envContent);
    process.env[key] = value;
}

// ==========================================
// ROTAS DE API - CONFIGURAÇÃO
// ==========================================
app.get('/api/config', (req, res) => {
    // Retorna senhas mascaradas por segurança (básico)
    const email = process.env.EMAIL_USER || '';
    const pass = process.env.EMAIL_PASS ? '********' : '';
    res.json({ emailUser: email, emailPass: pass, waReady: isWaReady });
});

app.post('/api/config/email', (req, res) => {
    const { emailUser, emailPass } = req.body;
    if (emailUser && emailPass) {
        updateEnv('EMAIL_USER', emailUser);
        if (emailPass !== '********') { // Só atualiza se o usuario digitou uma nova de fato
            updateEnv('EMAIL_PASS', emailPass);
        }
        res.json({ success: true });
    } else {
        res.status(400).json({ error: 'Dados Incompletos' });
    }
});

// ==========================================
// ROTAS DE API - WHATSAPP
// ==========================================
app.get('/api/wa/status', (req, res) => {
    res.json({ ready: isWaReady, qr: latestQrUrl });
});

app.post('/api/wa/init', (req, res) => {
    initWhatsApp();
    res.json({ status: 'Inicializando...' });
});

app.post('/api/wa/logout', async (req, res) => {
    try {
        if (waClient) {
            await waClient.logout();
            waClient.destroy();
            waClient = null;
        }
        isWaReady = false;
        latestQrUrl = null;
        res.json({ success: true });
    } catch (e) {
        res.status(500).json({ error: e.message });
    }
});

// ==========================================
// MUNICÍPIOS E COORDENADAS
// ==========================================
const MUNICIPIOS_JSON = path.join(__dirname, 'municipios.json');
let municipiosMap = {};
if (fs.existsSync(MUNICIPIOS_JSON)) {
    municipiosMap = JSON.parse(fs.readFileSync(MUNICIPIOS_JSON, 'utf8'));
}

app.get('/api/cities/coords', (req, res) => {
    const { name } = req.query;
    if (!name) return res.status(400).json({ error: 'Nome não fornecido' });
    const key = name.toLowerCase();
    const result = municipiosMap[key];
    if (result) {
        res.json(result);
    } else {
        res.status(404).json({ error: 'Não encontrado' });
    }
});

app.get('/api/cities/search', (req, res) => {
    const { q } = req.query;
    if (!q) return res.json([]);
    const query = q.toLowerCase();
    // Normalizar a string para buscar sem acentos que possam estar zoados etc.
    const normalize = str => str.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
    const normQ = normalize(query);
    
    // Pegar apenas as chaves que têm ", " pra evitar duplicidade entre 'Belém, PA' e 'Belém'
    const matchKeys = Object.keys(municipiosMap).filter(k => k.includes(', '));
    const results = matchKeys.filter(k => normalize(k).includes(normQ)).slice(0, 8);
    
    res.json(results);
});

// ==========================================
// ESTADO GERAL (Movidado pra cima p/ visibilidade)
// ==========================================
let scraperStatus = { active: false, progress: 0, found: 0, message: 'Aguardando início...', table: '' };

// ==========================================
// ROTAS DE API - WHATSAPP SYNC (VERIFICAÇÃO DE CONTATOS)
// ==========================================
async function verifyLeadsWhatsApp(tableName, niche = 'N/A', cities = []) {
    if (!isWaReady || !waClient) {
        writeLog("⚠️ WhatsApp não pronto para verificação automática.");
        
        // Mesmo sem WPP, vamos registrar o histórico da extração
        await recordScrapingHistory(tableName, niche, cities);

        scraperStatus.active = false;
        scraperStatus.progress = 100;
        scraperStatus.message = "Processo finalizado (WPP Ausente).";
        return;
    }

    try {
        writeLog(`🔍 Iniciando verificação automática para: ${tableName} (Nicho: ${niche})`);
        
        let query = supabase.from(tableName).select('id, telefone').is('is_whatsapp', null);
        if (tableName === 'leads_gerais' && niche) {
            query = query.eq('nicho', niche);
        }
        
        const { data: leads, error } = await query;

        if (error) throw error;
        
        const total = leads ? leads.length : 0;
        if (total > 0) {
            const tempPerLeadMs = 1500;
            let count = 0;
            for (const lead of leads) {
                count++;
                scraperStatus.progress = Math.round((count / total) * 100);
                const remainingSecs = Math.round(((total - count) * tempPerLeadMs) / 1000);
                const rmMs = Math.floor(remainingSecs / 60);
                const rmSs = remainingSecs % 60;
                scraperStatus.message = `Validando WhatsApp: ${count}/${total} leads. Tempo Restante: ~${rmMs > 0 ? rmMs + 'm ' : ''}${rmSs}s`;

                if (!lead.telefone || lead.telefone === 'Não encontrado') {
                    await supabase.from(tableName).update({ is_whatsapp: false }).eq('id', lead.id);
                    continue;
                }

                const cleaned = lead.telefone.replace(/\D/g, '');
                const phoneWithCountry = cleaned.startsWith('55') ? cleaned : '55' + cleaned;

                try {
                    const id = await waClient.getNumberId(phoneWithCountry);
                    await supabase.from(tableName).update({ is_whatsapp: !!id }).eq('id', lead.id);
                } catch (e) {
                    await supabase.from(tableName).update({ is_whatsapp: false }).eq('id', lead.id);
                }
                
                await new Promise(r => setTimeout(r, tempPerLeadMs - 500));
            }
        }

        // Registrar no histórico de scraping
        await recordScrapingHistory(tableName, niche, cities, total);
        
        scraperStatus.active = false;
        scraperStatus.progress = 100;
        scraperStatus.message = `Processo 100% Finalizado! Leads prontos no banco.`;
    } catch (e) {
        writeLog(`❌ Erro na verificação: ${e.message}`);
        scraperStatus.active = false;
        scraperStatus.progress = 100;
        scraperStatus.message = `Processo finalizado com erro de conexão.`;
    }
}

app.get('/api/wa/sync-leads', async (req, res) => {
    const { tableName, niche, cities } = req.query;
    if (!isWaReady || !waClient) {
        return res.status(400).json({ error: 'WhatsApp não conectado' });
    }
    const targetTable = tableName || 'leads_cenografia';
    const parsedCities = cities ? cities.split(',') : [];
    
    verifyLeadsWhatsApp(targetTable, niche || 'Cenografia', parsedCities);
    res.json({ success: true, message: 'Verificação iniciada em background.' });
});

// ==========================================
// HISTÓRICO DE SCRAPING (DINÂMICO)
// ==========================================
app.get('/api/scraping/history', async (req, res) => {
    try {
        const { data, error } = await supabase
            .from('scraping_history')
            .select('*')
            .order('created_at', { ascending: false });
        
        if (error) throw error;
        res.json(data);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

const { startCampaign, stopCampaign, setPaused, getOutreachStatus } = require('./auto_outreach');
const { scrapeGoogleMaps } = require('./scraper');

app.post('/api/campanha/start', async (req, res) => {
    const {
        tableName,
        sendEmail,
        sendWa,
        isABTest,
        waMessage,
        waMessageB,
        emailSubject,
        emailSubjectB,
        emailBody,
        emailBodyB
    } = req.body;

    // Registrar no histórico de campanhas
    try {
        await supabase.from('campaign_history').insert({
            name: `Campanha ${new Date().toLocaleDateString()}`,
            table_name: tableName,
            send_email: sendEmail,
            send_wa: sendWa,
            status: 'running'
        });
    } catch (e) {
        console.error("Erro ao registrar campanha", e);
    }

    startCampaign(waClient, {
        tableName,
        sendEmail,
        sendWa,
        isABTest,
        waMessage,
        waMessageB,
        emailSubject,
        emailSubjectB,
        emailBody,
        emailBodyB
    });
    res.json({ success: true, message: 'Campanha Iniciada!' });
});

app.post('/api/campanha/stop', (req, res) => {
    stopCampaign();
    res.json({ success: true, message: 'Parada Solicitada' });
});

app.post('/api/campanha/pause', (req, res) => {
    const { paused } = req.body;
    setPaused(paused);
    res.json({ success: true, paused });
});

// ==========================================
// ESTADO DO SCRAPER (Inicializado no topo do arquivo)
// ==========================================

app.get('/api/mineracao/status', (req, res) => {
    res.json(scraperStatus);
});

app.post('/api/mineracao/start', (req, res) => {
    const { niche } = req.body;
    let { cities } = req.body;

    // Garantir que cities seja um array (pode vir como string separada por vírgula do front)
    if (typeof cities === 'string') {
        cities = cities.split(',').map(c => c.trim()).filter(c => c.length > 0);
    }
    
    if (!cities || !Array.isArray(cities) || cities.length === 0) {
        return res.status(400).json({ error: 'Lista de cidades inválida' });
    }

    console.log(`🚀 Iniciando scraping: ${niche} em ${cities.length} cidades: ${cities.join(', ')}`);

    // Forçamos o uso da tabela mestre segura.
    const tableName = 'leads_gerais';
    // Geramos a key unica do historico para nao dar conflito de Constraint unique
    const uniqueHistoryKey = `leads_gerais_${niche.toLowerCase().replace(/\s+/g, '_')}`;
    
    scraperStatus = { 
        active: true, 
        progress: 0, 
        found: 0, 
        message: `Iniciando busca por ${niche} em ${cities.length} cidades...`,
        table: tableName,
        niche: niche,
        cities: cities
    };

    // Lógica real de scraping
    (async () => {
        let totalLeads = 0;
        
        for (let i = 0; i < cities.length; i++) {
            const city = cities[i];
            scraperStatus.message = `Minerando ${niche} em ${city} (${i + 1}/${cities.length})...`;
            
            try {
                // Chama o scraper real (limite de 500 por cidade para pegar o máximo possível)
                const leadsFound = await scrapeGoogleMaps(niche, city, 500);
                
                if (leadsFound.length > 0) {
                    // Mapeia para o formato do Supabase
                    const leadsToInsert = leadsFound.map(l => ({
                        nome: l.nome,
                        telefone: l.telefone,
                        endereco: l.endereco,
                        site: l.site, // Changed from l.website to l.site if it was l.website, but it was already l.site
                        email: l.email,
                        nicho: niche,
                        cidade: city,
                        status_venda: 'pesquisado', // Updated status field
                        is_whatsapp: null
                    }));

                    // Usamos UPSERT para evitar duplicados baseados no telefone
                    const { error: insertError } = await supabase
                        .from(tableName)
                        .upsert(leadsToInsert, { 
                            onConflict: 'telefone',
                            ignoreDuplicates: true // Mantém o lead original se já existe
                        });

                    if (insertError) writeLog("❌ Erro ao salvar leads: " + insertError.message);
                    
                    totalLeads += leadsFound.length;
                    scraperStatus.found = totalLeads;
                }
            } catch (err) {
                writeLog(`❌ Erro no scraper para ${city}: ${err.message}`);
            }

            scraperStatus.progress = Math.round(((i + 1) / cities.length) * 100);
        }
        
        // Registrar no histórico de mineração (opcional, já que agora temos o leads_gerais)
        await recordScrapingHistory(tableName, niche, cities, totalLeads);

        // Disparar verificação automática de WhatsApp para os novos leads de TODAS as cidades processadas
        await verifyLeadsWhatsApp(tableName, niche, cities);

        scraperStatus.active = false;
        scraperStatus.message = `Concluído! ${totalLeads} leads reais coletados e validados no WhatsApp.`;
    })();

    res.json({ success: true, message: 'Scraping iniciado em background' });
});

// ==========================================
// ROTAS DE API - HISTORICO DE CAMPANHAS
// ==========================================
app.get('/api/history', (req, res) => {
    try {
        const historyPath = path.join(__dirname, 'campaign_history.json');
        if (fs.existsSync(historyPath)) {
            const data = fs.readFileSync(historyPath, 'utf8');
            res.json(JSON.parse(data));
        } else {
            res.json([]);
        }
    } catch (err) {
        res.status(500).json({ error: 'Erro ao ler histórico' });
    }
});

// ==========================================
// ROTAS DE API - DASHBOARD ANTIGAS (MANTIDAS)
// ==========================================
app.get('/api/status', (req, res) => {
    try {
        const statusPath = path.join(__dirname, 'status.json');
        const outreach = getOutreachStatus();

        if (fs.existsSync(statusPath)) {
            const status = JSON.parse(fs.readFileSync(statusPath, 'utf8'));
            res.json({ ...status, isPaused: outreach.isPaused, isRunning: outreach.isRunning });
        } else {
            res.json({ action: 'Inativo', timeRemaining: null, isPaused: outreach.isPaused, isRunning: outreach.isRunning });
        }
    } catch (err) {
        res.json({ action: 'Erro', timeRemaining: null });
    }
});

app.get('/api/logs', (req, res) => {
    try {
        const logPath = path.join(__dirname, 'session_logs.txt');
        if (fs.existsSync(logPath)) {
            const logs = fs.readFileSync(logPath, 'utf8');
            res.json(logs.split('\n').filter(line => line.trim()));
        } else {
            res.json([]);
        }
    } catch (err) {
        res.json([]);
    }
});

app.get('/api/leads', async (req, res) => {
    console.log(`[API] GET /api/leads - Query: ${JSON.stringify(req.query)}`);
    try {
        let targetTable = req.query.tableName || 'leads_gerais';
        let nicheFilter = req.query.niche || null;

        // Se o nome da tabela vier no formato virtual (ex: leads_gerais_clinica_odontologica)
        // Precisamos mapear para a tabela real (leads_gerais) e extrair o nicho.
        if (targetTable.startsWith('leads_gerais_')) {
            const virtualName = targetTable;
            targetTable = 'leads_gerais';
            
            // Tenta buscar o nicho real no histórico se não foi passado via query
            if (!nicheFilter) {
                try {
                    const { data: hist } = await supabase.from('scraping_history').select('niche').eq('table_name', virtualName).single();
                    if (hist) nicheFilter = hist.niche;
                } catch(e) {}
            }
        }

        let query = supabase.from(targetTable).select('*').order('created_at', { ascending: false });
        
        if (targetTable === 'leads_gerais') {
            if (nicheFilter) query = query.eq('nicho', nicheFilter);
            
            const cityFilter = req.query.cidade;
            if (cityFilter) {
                const citiesArr = cityFilter.split(',').map(c => c.trim()).filter(c => c.length > 0);
                if (citiesArr.length > 0) {
                    query = query.in('cidade', citiesArr);
                }
            }
        }

        const { data: leads, error } = await query;

        if (error) throw error;

        // Salvar no Supabase
        // NOTE: This upsert operation is typically done in a POST route,
        // but is placed here as per user instruction.
        // It will attempt to upsert a single, undefined 'lead' object.
        // This part of the code might need review by the user.
        // For now, it's commented out to prevent runtime errors with an undefined 'lead'.
        /*
        const { error: supabaseError } = await supabase
            .from('leads')
            .upsert({
                nome: lead.nome, // 'lead' is not defined in this scope
                telefone: lead.telefone, // 'lead' is not defined in this scope
                email: lead.email, // 'lead' is not defined in this scope
                email_enviado: true,
                wa_enviado: true,
                email_status: 'sent',
                wa_status: 'delivered'
            }, { onConflict: 'telefone' });
        if (supabaseError) console.error("Supabase upsert error:", supabaseError);
        */

        const stats = {
            total: leads.length,
            emailStatus: { 
                sent: leads.filter(l => l.email_enviado || l.status_venda === 'email_enviado' || l.status_venda === 'sucesso').length 
            },
            waStatus: { 
                sent: leads.filter(l => l.wa_enviado || l.status_venda === 'wa_enviado' || l.status_venda === 'sucesso').length 
            }
        };

        res.json({ leads, stats });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// Helper para validar leads no WhatsApp automaticamente
async function verifyLeadsWhatsApp(tableName, niche, cities) {
    writeLog(`🔍 Verificando WhatsApp para leads de: ${niche}...`);
    scraperStatus.message = "📱 Validando números no WhatsApp...";
    
    try {
        // Buscar apenas leads desta busca que não foram verificados
        const { data: leads, error } = await supabase
            .from('leads_gerais')
            .select('id, telefone')
            .eq('nicho', niche)
            .in('cidade', cities)
            .is('is_whatsapp', null);

        if (error) throw error;
        if (!leads || leads.length === 0) {
            writeLog("✅ Nenhum lead novo para validar WhatsApp.");
            return;
        }

        let verifiedCount = 0;
        for (let j = 0; j < leads.length; j++) {
            const lead = leads[j];
            if (!isWaReady || !waClient) break;

            // Progresso na UI
            scraperStatus.message = `Validando WhatsApp (${j + 1}/${leads.length})...`;
            
            let num = lead.telefone.replace(/\D/g, '');
            if (num.length > 0) {
                // Se for BR e não tiver o 55, adiciona
                if (num.length >= 10 && !num.startsWith('55')) num = '55' + num;
                
                try {
                    // getNumberId é mais preciso que isRegisteredUser manual
                    const numberId = await waClient.getNumberId(num);
                    const isRegistered = !!numberId;
                    
                    await supabase.from('leads_gerais').update({ 
                        is_whatsapp: isRegistered,
                        status_venda: isRegistered ? 'whatsapp_confirmado' : 'pesquisado'
                    }).eq('id', lead.id);

                    if (isRegistered) verifiedCount++;
                } catch (err) {
                    console.error(`Erro ao verificar ${num}:`, err.message);
                }
            }
            // Delay leve para evitar bloqueios
            await new Promise(r => setTimeout(r, 600));
        }

        writeLog(`✅ WhatsApp verificado! Encontrados: ${verifiedCount} ativos.`);
    } catch (e) {
        writeLog(`❌ Falha na verificação de WA: ${e.message}`);
    }
}

// Helper para registrar histórico
async function recordScrapingHistory(tableName, niche, cities, fallbackCount = 0) {
    try {
        let countQuery = supabase.from(tableName).select('id', { count: 'exact' });
        if (tableName === 'leads_gerais' && niche) {
            countQuery = countQuery.eq('nicho', niche);
        }
        const { data: finalLeads } = await countQuery;
        const finalCount = (finalLeads && finalLeads.length > 0) ? finalLeads.length : fallbackCount;

        const historyTableKey = tableName === 'leads_gerais' ? `leads_gerais_${niche.toLowerCase().replace(/\s+/g, '_')}` : tableName;

        const { error: historyError } = await supabase.from('scraping_history').insert({
            niche,
            cities,
            leads_count: finalCount,
            table_name: historyTableKey,
            created_at: new Date().toISOString()
        });

        if (historyError) {
            writeLog(`❌ Erro ao salvar histórico: ${historyError.message}`);
        } else {
            writeLog(`✅ Histórico registrado para ${niche}. ${finalCount} leads.`);
        }
    } catch (e) {
        writeLog(`❌ Falha crítica ao registrar histórico: ${e.message}`);
    }
}

app.get('/api/leads/clean-duplicates', async (req, res) => {
    try {
        writeLog("🧹 Iniciando limpeza de leads duplicatos...");
        
        // SQL para deletar duplicados mantendo o registro mais antigo
        const { error } = await supabase.rpc('delete_duplicate_leads');
        
        // Se a RPC não existir, tentamos via query direta (mais pesado)
        if (error) {
            const { data: allLeads } = await supabase.from('leads_gerais').select('id, telefone').order('id', { ascending: true });
            const seen = new Set();
            const toDelete = [];
            
            allLeads.forEach(l => {
                if (seen.has(l.telefone)) toDelete.push(l.id);
                else seen.add(l.telefone);
            });

            if (toDelete.length > 0) {
                await supabase.from('leads_gerais').delete().in('id', toDelete);
                res.json({ success: true, removed: toDelete.length });
            } else {
                res.json({ success: true, removed: 0 });
            }
        } else {
            res.json({ success: true, message: 'Limpeza via RPC concluída' });
        }
    } catch (e) {
        res.status(500).json({ error: e.message });
    }
});

app.get('/api/scraping/history', async (req, res) => {
    try {
        const { data, error } = await supabase.from('scraping_history').select('*').order('created_at', { ascending: false });
        if (error) throw error;
        res.json(data);
    } catch (e) {
        res.status(500).json({ error: e.message });
    }
});

// ==========================================
// INICIALIZAÇÃO E ROTAS WEB
// ==========================================
app.get('/', (req, res) => {
    res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

// Health check para monitoramento
app.get('/api/health', (req, res) => {
    res.json({ 
        status: 'UP', 
        timestamp: new Date().toISOString(),
        supabase: !!supabase,
        whatsapp: isWaReady ? 'CONNECTED' : 'NOT_CONNECTED'
    });
});

// Tratamento centralizado de erros para evitar quedas silenciosas
process.on('unhandledRejection', (reason, promise) => {
    const msg = `🛑 UNHANDLED REJECTION: ${reason}`;
    if (typeof writeLog === 'function') writeLog(msg);
    console.error('Unhandled Rejection at:', promise, 'reason:', reason);
});

process.on('uncaughtException', (err) => {
    const msg = `🛑 UNCAUGHT EXCEPTION: ${err.message}`;
    if (typeof writeLog === 'function') writeLog(msg);
    console.error('Uncaught Exception:', err);
});

app.listen(PORT, '0.0.0.0', () => {
    console.log(`🚀 API + WPP Módulo Online na porta ${PORT} (0.0.0.0)`);
    console.log(`📡 Conectado ao Supabase: ${process.env.SUPABASE_URL}`);
    
    // Auto-inicializar WhatsApp para o QR Code aparecer logo de cara
    // Colocamos um pequeno delay para garantir que o server já esteja respondendo
    setTimeout(() => {
        writeLog("⚡ Auto-inicializando WhatsApp no startup...");
        initWhatsApp();
    }, 3000);
});
