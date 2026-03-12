document.addEventListener('DOMContentLoaded', () => {
    // ==========================================
    // NAVEGAÇÃO E UI
    // ==========================================
    const navItems = document.querySelectorAll('.nav-item');
    const viewPanels = document.querySelectorAll('.view-panel');
    const pageTitle = document.getElementById('pageTitle');
    const pageDescription = document.getElementById('pageDescription');

    const viewContentMap = {
        'dashboard': { title: 'Dashboard', desc: 'Status em tempo real do processamento de leads' },
        'config': { title: 'Configurações', desc: 'Gerencie as credenciais e conexões do sistema' },
        'mineracao': { title: 'Captação (Scraping)', desc: 'Extração dinâmica direto do Google Maps' },
        'historico': { title: 'Histórico de Campanhas', desc: 'Confira as métricas e logs das campanhas passadas' }
    };

    navItems.forEach(item => {
        item.addEventListener('click', (e) => {
            e.preventDefault();
            navItems.forEach(n => n.classList.remove('active'));
            item.classList.add('active');

            const targetId = item.getAttribute('data-target');
            viewPanels.forEach(panel => {
                panel.classList.toggle('active', panel.id === targetId);
            });

            if (viewContentMap[targetId]) {
                pageTitle.innerText = viewContentMap[targetId].title;
                pageDescription.innerText = viewContentMap[targetId].desc;
            }
        });
    });

    // ==========================================
    // MODAL DA NOVA CAMPANHA
    // ==========================================
    const campaignModal = document.getElementById('campaignModal');
    const btnOpenCampaignModal = document.getElementById('btnOpenCampaignModal');
    const topActionsContainer = document.querySelector('.top-actions');
    const btnCloseCampaignModal = document.getElementById('btnCloseCampaignModal');

    if (btnOpenCampaignModal) {
        btnOpenCampaignModal.addEventListener('click', () => {
            if (campaignModal) campaignModal.style.display = 'flex';
        });
    }

    // ==========================================
    // NOTIFICAÇÕES (TOAST)
    // ==========================================
    function showToast(message, type = 'info') {
        const container = document.getElementById('toast-container');
        if (!container) return;

        const toast = document.createElement('div');
        toast.className = `toast ${type}`;
        
        let icon = '🔔';
        if (type === 'success') icon = '✅';
        if (type === 'error') icon = '❌';

        toast.innerHTML = `<span>${icon}</span> <span>${message}</span>`;
        container.appendChild(toast);

        setTimeout(() => {
            toast.classList.add('fade-out');
            setTimeout(() => toast.remove(), 500);
        }, 4000);
    }

    if (btnCloseCampaignModal) {
        btnCloseCampaignModal.addEventListener('click', () => {
            if (campaignModal) campaignModal.style.display = 'none';
        });
    }

    // ==========================================
    // DASHBOARD LOGIC (Gráfico, Tabelas, Status)
    // ==========================================
    let allLeads = [];
    let stats = {};
    let pieChart = null;

    function renderChart(leadsArray) {
        let countEmail = leadsArray.filter(l => l.email && l.email.includes('@') && !l.email.includes("não")).length;
        let countTel = leadsArray.filter(l => l.telefone && l.telefone.trim().length > 5 && !l.telefone.includes("Não")).length;
        let countWa = leadsArray.filter(l => l.is_whatsapp === true).length;
        let countIncomplete = leadsArray.filter(l => (!l.email || l.email.includes("não")) && (!l.telefone || l.telefone.includes("Não"))).length;

        const total = leadsArray.length;
        const totalEl = document.getElementById('analyticsTotalNum');
        if (totalEl) totalEl.innerText = total;

        const data = [
            { idStr: 'Email', count: countEmail },
            { idStr: 'Tel', count: countTel },
            { idStr: 'Wa', count: countWa },
            { idStr: 'Inc', count: countIncomplete }
        ];

        // Animação atrasada um fiozinho para garantir a renderização
        setTimeout(() => {
            data.forEach(item => {
                const bar = document.getElementById(`bar${item.idStr}Ui`);
                const perc = document.getElementById(`perc${item.idStr}Ui`);
                if (bar && perc) {
                    let valPerc = total > 0 ? ((item.count / total) * 100).toFixed(0) : 0;
                    bar.style.height = `${valPerc}%`;
                    perc.innerHTML = `${valPerc}%<br><span style="font-size: 0.65rem; font-weight: 400; opacity: 0.8;">(${item.count})</span>`;
                }
            });
        }, 50);
    }

    function renderTable() {
        const searchInput = document.getElementById('searchInput');
        const filterEl = document.getElementById('statusFilter');
        const nicheEl = document.getElementById('nicheFilter');
        if (!searchInput || !filterEl || !nicheEl) return;

        const searchTerm = searchInput.value.toLowerCase();
        const filter = filterEl.value;
        const targetNiche = nicheEl.value;
        const tbody = document.getElementById('leadsBody');
        tbody.innerHTML = '';

        const filtered = allLeads.filter(l => {
            const matchesSearch = (l.nome && l.nome.toLowerCase().includes(searchTerm)) || (l.email && l.email.toLowerCase().includes(searchTerm));
            
            let matchesStatus = true;
            if (filter === 'pending_email') matchesStatus = !l.email_enviado && l.status_venda !== 'email_enviado' && l.status_venda !== 'sucesso';
            else if (filter === 'pending_wa') matchesStatus = !l.wa_enviado && l.status_venda !== 'wa_enviado' && l.status_venda !== 'sucesso';
            else if (filter === 'sent_both') matchesStatus = (l.email_enviado || l.status_venda === 'email_enviado' || l.status_venda === 'sucesso') && (l.wa_enviado || l.status_venda === 'wa_enviado' || l.status_venda === 'sucesso');

            let matchesNiche = true;
            if (targetNiche !== 'all') {
                matchesNiche = (l.nicho === targetNiche);
            }

            return matchesSearch && matchesStatus && matchesNiche;
        });

        // Atualizar contador de leads na UI para ser relativo ao filtro
        const totalLeadsEl = document.getElementById('totalLeads');
        if (totalLeadsEl) {
            totalLeadsEl.innerText = filtered.length;
            // Se houver algum elemento de subtexto, poderíamos mostrar o total geral lá
        }

        filtered.forEach(lead => {
            const tr = document.createElement('tr');

            tr.innerHTML = `
                <td>${lead.nome || 'N/A'}</td>
                <td>${lead.telefone || 'N/A'}</td>
                <td>${lead.email || 'N/A'}</td>
                <td class="center">${(lead.email_enviado || lead.status_venda === 'email_enviado' || lead.status_venda === 'sucesso') ? (lead.email_status ? '<span style="color:#ef4444;">❌</span>' : '✅') : '⏳'}</td>
                <td class="center">${(lead.wa_enviado || lead.status_venda === 'wa_enviado' || lead.status_venda === 'sucesso') ? (lead.wa_status ? '<span style="color:#ef4444;">⛔</span>' : '✅') : '⏳'}</td>
            `;
            tbody.appendChild(tr);
        });

        // Atualiza gráfico sempre que filtra a tabela
        renderChart(filtered);
    }

    // Event Listeners para Filtros
    document.getElementById('searchInput')?.addEventListener('input', renderTable);
    document.getElementById('statusFilter')?.addEventListener('change', renderTable);
    document.getElementById('nicheFilter')?.addEventListener('change', renderTable);

    async function fetchData() {
        try {
            const res = await fetch('/api/leads');
            const data = await res.json();
            allLeads = data.leads;
            stats = data.stats;

            if (document.getElementById('totalLeads')) {
                document.getElementById('totalLeads').innerText = stats.total;
                document.getElementById('emailsSent').innerText = stats.emailStatus.sent;
                document.getElementById('waSent').innerText = stats.waStatus.sent;

                const emailPerc = stats.total > 0 ? ((stats.emailStatus.sent / stats.total) * 100) : 0;
                const waPerc = stats.total > 0 ? ((stats.waStatus.sent / stats.total) * 100) : 0;

                document.getElementById('emailProgress').style.width = `${emailPerc}%`;
                document.getElementById('waProgress').style.width = `${waPerc}%`;
            }

            renderTable();
            
            // Popular Filtro de Niche
            const nicheFilter = document.getElementById('nicheFilter');
            if (nicheFilter && allLeads.length > 0) {
                const currentVal = nicheFilter.value;
                const niches = [...new Set(allLeads.map(l => l.nicho).filter(n => n))];
                let html = '<option value="all">Todos os Nichos</option>';
                niches.forEach(n => {
                    html += `<option value="${n}" ${n === currentVal ? 'selected' : ''}>${n}</option>`;
                });
                nicheFilter.innerHTML = html;
            }

            const lastUpEl = document.getElementById('lastUpdate');
            if (lastUpEl) lastUpEl.innerText = `Atualizado às ${new Date().toLocaleTimeString()}`;
        } catch (err) { }
    }

    async function getStatus() {
        try {
            const res = await fetch('/api/status');
            const status = await res.json();

            const emailActionEl = document.getElementById('emailAction');
            const emailCountdownEl = document.getElementById('emailCountdown');
            const waActionEl = document.getElementById('waAction');
            const waCountdownEl = document.getElementById('waCountdown');

            if (status.emailAction && emailActionEl) emailActionEl.innerText = status.emailAction;
            if (status.emailTimeRemaining && emailCountdownEl) {
                emailCountdownEl.style.display = 'block';
                emailCountdownEl.innerText = `${status.emailTimeRemaining}s...`;
            } else if (emailCountdownEl) { emailCountdownEl.style.display = 'none'; }

            if (status.waAction && waActionEl) waActionEl.innerText = status.waAction;
            if (status.waTimeRemaining && waCountdownEl) {
                waCountdownEl.style.display = 'block';
                waCountdownEl.innerText = `${status.waTimeRemaining}s...`;
            } else if (waCountdownEl) { waCountdownEl.style.display = 'none'; }

            // Lógica do botão de Pausar/Retomar
            if (!status.isRunning) {
                if (document.getElementById('btnPauseCampaign')) {
                    document.getElementById('btnPauseCampaign').remove();
                }
            } else {
                renderPauseButton(status.isPaused);
            }
        } catch (err) { }
    }

    function renderPauseButton(isPaused) {
        let btnPause = document.getElementById('btnPauseCampaign');
        if (!btnPause) {
            btnPause = document.createElement('button');
            btnPause.id = 'btnPauseCampaign';
            btnPause.className = 'btn warning';
            btnPause.style.fontSize = '0.95rem';
            btnPause.style.padding = '0.6rem 1.25rem';
            btnPause.style.borderRadius = '8px';
            btnPause.style.display = 'flex';
            btnPause.style.alignItems = 'center';
            btnPause.style.backgroundColor = '#f59e0b'; // Cor âmbar/laranja
            btnPause.style.color = '#fff';
            btnPause.style.border = 'none';
            btnPause.style.cursor = 'pointer';
            btnPause.style.gap = '0.5rem';
            btnPause.style.transition = 'all 0.2s';
            
            btnPause.onclick = async () => {
                const currentStatus = btnPause.getAttribute('data-paused') === 'true';
                try {
                    const res = await fetch('/api/campanha/pause', {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({ paused: !currentStatus })
                    });
                    const data = await res.json();
                    showToast(data.paused ? '⏸️ Envios Pausados' : '▶️ Envios Retomados');
                    getStatus();
                } catch (e) {
                    showToast('❌ Erro ao alterar estado');
                }
            };
            
            if (topActionsContainer && btnOpenCampaignModal) {
                topActionsContainer.insertBefore(btnPause, btnOpenCampaignModal);
            }
        }
        
        btnPause.setAttribute('data-paused', isPaused);
        btnPause.innerHTML = isPaused ? '<span>▶️</span> Retomar Envios' : '<span>⏸️</span> Pausar Envios';
        btnPause.style.backgroundColor = isPaused ? '#10b981' : '#f59e0b'; // Verde para Retomar, Laranja para Pausar
    }

    async function getLogs() {
        try {
            const res = await fetch('/api/logs');
            const logs = await res.json();
            const logsContainer = document.getElementById('operationLogs');
            if (logsContainer && Array.isArray(logs)) {
                logsContainer.innerHTML = logs.map(line => `
                    <div style="margin-bottom: 5px; border-bottom: 1px solid rgba(255,255,255,0.05); padding-bottom: 2px;">
                        ${line}
                    </div>
                `).join('');
                // Auto-scroll
                logsContainer.scrollTop = logsContainer.scrollHeight;
            }
        } catch (err) { }
    }

    if (document.getElementById('searchInput')) {
        document.getElementById('searchInput').addEventListener('input', renderTable);
        document.getElementById('statusFilter').addEventListener('change', renderTable);
    }

    // Iniciar Loops do Dashboard
    fetchData();
    getStatus();
    getLogs();

    setInterval(fetchData, 8000);
    setInterval(getStatus, 1000);
    setInterval(getLogs, 4000);
    setInterval(updateMineracaoStatus, 3000);

    // ==========================================
    // STATUS DE MINERAÇÃO EM TEMPO REAL
    // ==========================================
    let lastMinerFoundCount = 0;

    async function updateMineracaoStatus() {
        try {
            const res = await fetch('/api/mineracao/status');
            const status = await res.json();
            
            const stsWrapper = document.getElementById('miningStatusWrapper');
            const miningHighlight = document.getElementById('miningCountHighlight');
            const minerCount = document.getElementById('minerLeadCount');
            const minerBody = document.getElementById('minerLeadsBody');

            if (status.active) {
                if (stsWrapper) {
                    stsWrapper.style.display = 'block';
                    stsWrapper.innerHTML = `🚀 ${status.message} | 📉 ${status.progress}% | ✅ Coletados: <b>${status.found}</b>`;
                }
                
                if (status.found > lastMinerFoundCount || (status.found > 0 && minerBody && minerBody.children.length === 0)) {
                    lastMinerFoundCount = status.found;
                    
                    // Buscar leads reais para mostrar na tabela da aba de mineração
                    const leadsRes = await fetch(`/api/leads?niche=${encodeURIComponent(status.niche)}&cidade=${encodeURIComponent(status.cities.join(','))}`);
                    const leadsData = await leadsRes.json();
                    
                    if (minerBody && leadsData.leads) {
                        if (minerCount) minerCount.innerText = `${leadsData.leads.length} Total`;
                        minerBody.innerHTML = leadsData.leads.map(l => `
                            <tr>
                                <td style="padding: 0.75rem 1rem; border-bottom: 1px solid var(--border); font-size: 0.85rem;">${l.nome}</td>
                                <td style="padding: 0.75rem 1rem; border-bottom: 1px solid var(--border); font-size: 0.85rem;">${l.cidade || 'N/A'}</td>
                                <td style="padding: 0.75rem 1rem; border-bottom: 1px solid var(--border); font-size: 0.85rem; text-align: center;">
                                    ${l.is_whatsapp === true ? '<span style="color:var(--wa-color); font-weight:600;">✅ WhatsApp</span>' : 
                                      l.is_whatsapp === false ? '<span style="color:var(--text-secondary)">❌ Sem WA</span>' : 
                                      '<span style="color:var(--accent)">⏳ Verif...</span>'}
                                </td>
                            </tr>
                        `).join('');
                    }
                }
            } else {
                if (stsWrapper && !stsWrapper.innerText.includes("Concluído")) {
                    stsWrapper.style.display = 'none';
                }
            }
        } catch (e) { }
    }

    // ==========================================
    // CONFIGURAÇÕES (Email / WhatsApp)
    // ==========================================
    async function loadConfig() {
        try {
            const res = await fetch('/api/config');
            const data = await res.json();
            if (data.emailUser) document.getElementById('emailUser').value = data.emailUser;
            if (data.emailPass) document.getElementById('emailPass').value = data.emailPass;
            updateWaStatus(data.waReady, null);
        } catch (err) { }
    }
    loadConfig();

    async function checkWaStatus() {
        try {
            const res = await fetch('/api/wa/status');
            const data = await res.json();
            updateWaStatus(data.ready, data.qr);
        } catch (err) { }
    }
    setInterval(checkWaStatus, 3000);

    function updateWaStatus(isReady, qrCode = null) {
        const box = document.getElementById('waConfigStatus');
        const qrContent = document.getElementById('waQrContainer');
        const qrImg = document.getElementById('waQrImage');
        const btnDis = document.getElementById('btnWpDisconnect');
        const btnCon = document.getElementById('btnWpConnect');

        if (!box) return;

        if (isReady) {
            box.className = 'status-box connected';
            box.innerHTML = '🟢 Sessão do WhatsApp está ativa!';
            if (qrContent) qrContent.style.display = 'none';
            if (btnDis) btnDis.style.display = 'inline-block';
            if (btnCon) btnCon.style.display = 'none';
        } else {
            if (qrCode) {
                box.className = 'status-box pending';
                box.innerHTML = '⏳ Escaneie o código abaixo para conectar...';
                if (btnCon) btnCon.style.display = 'none';
                if (btnDis) btnDis.style.display = 'none';
                
                if (qrContent && qrImg) {
                    qrContent.style.display = 'block';
                    qrImg.src = qrCode;
                }
            } else {
                box.className = 'status-box disconnected';
                box.innerHTML = '🔴 Aguardando Inicialização';
                if (btnDis) btnDis.style.display = 'none';
                if (btnCon) btnCon.style.display = 'inline-block';
                if (qrContent) qrContent.style.display = 'none';
            }
        }
    }

    document.getElementById('btnWpDisconnect')?.addEventListener('click', async () => {
        if (confirm("Desconectar permanentemente o WhatsApp?")) {
            await fetch('/api/wa/logout', { method: 'POST' });
        }
    });

    document.getElementById('btnWpConnect')?.addEventListener('click', async () => {
        const box = document.getElementById('waConfigStatus');
        if (box) {
            box.innerHTML = "⏳ Iniciando nova instância. Aguarde...";
            box.className = "status-box pending";
        }
        await fetch('/api/wa/init', { method: 'POST' });
    });

    document.getElementById('emailConfigForm')?.addEventListener('submit', async (e) => {
        e.preventDefault();
        const user = document.getElementById('emailUser').value;
        const pass = document.getElementById('emailPass').value;
        try {
            const res = await fetch('/api/config/email', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ emailUser: user, emailPass: pass })
            });
            if (res.ok) alert("Configurações Salvas com Sucesso!");
        } catch (err) { alert("Erro ao Salvar."); }
    });

    // ==========================================
    // NOVA CAMPANHA (DISPAROS MÚLTIPLOS)
    // ==========================================
    const cWa = document.getElementById('cWa');
    const cEmail = document.getElementById('cEmail');
    const cABTest = document.getElementById('cABTest');

    const toggleMsgSections = () => {
        document.getElementById('waMsgSection').style.display = cWa.checked ? 'block' : 'none';
        document.getElementById('emailMsgSection').style.display = cEmail.checked ? 'block' : 'none';
        
        // Se A/B Test estiver ativo, mostra campos extras
        const showVariants = cABTest.checked;
        document.getElementById('waVariantB').style.display = (showVariants && cWa.checked) ? 'block' : 'none';
        document.getElementById('emailVariantB').style.display = (showVariants && cEmail.checked) ? 'block' : 'none';
    };

    [cWa, cEmail, cABTest].forEach(el => el?.addEventListener('change', toggleMsgSections));
    // Inicializar visibilidade
    toggleMsgSections();

    document.getElementById('btnStartCampaign')?.addEventListener('click', async () => {
        const sendWa = cWa?.checked;
        const sendEmail = cEmail?.checked;
        const isABTest = cABTest?.checked;
        const tableName = document.getElementById('tableTarget')?.value;

        // Capturar conteúdos de mensagem
        const payload = {
            tableName,
            sendWa,
            sendEmail,
            isABTest,
            waMessage: document.getElementById('waMessage')?.value,
            waMessageB: document.getElementById('waMessageB')?.value,
            emailSubject: document.getElementById('emailSubject')?.value,
            emailBody: document.getElementById('emailBody')?.value,
            emailSubjectB: document.getElementById('emailSubjectB')?.value,
            emailBodyB: document.getElementById('emailBodyB')?.value
        };

        try {
            const res = await fetch('/api/campanha/start', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(payload)
            });
            const data = await res.json();
            
            if (data.success) {
                showToast(data.message, 'success');
                if (campaignModal) campaignModal.style.display = 'none';
            } else {
                showToast(data.error || 'Erro ao iniciar', 'error');
            }

            document.getElementById('btnStartCampaign').style.opacity = '0.5';
            document.getElementById('btnStartCampaign').disabled = true;
            document.getElementById('btnStartCampaign').innerText = "🤖 Rodando...";

            document.getElementById('btnStopCampaign').style.opacity = '1';
            document.getElementById('btnStopCampaign').disabled = false;
            document.getElementById('btnStopCampaign').style.cursor = "pointer";

        } catch (e) { console.error(e); alert('Erro ao Iniciar'); }
    });

    document.getElementById('btnStopCampaign')?.addEventListener('click', async () => {
        try {
            const res = await fetch('/api/campanha/stop', { method: 'POST' });
            const data = await res.json();
            alert(data.message);

            document.getElementById('btnStartCampaign').style.opacity = '1';
            document.getElementById('btnStartCampaign').disabled = false;
            document.getElementById('btnStartCampaign').innerText = "⚡ Iniciar Disparos";

            document.getElementById('btnStopCampaign').style.opacity = '0.5';
            document.getElementById('btnStopCampaign').disabled = true;
            document.getElementById('btnStopCampaign').style.cursor = "not-allowed";
        } catch (e) { alert('Erro ao Parar'); }
    });

    // ==========================================
    // MINERAÇÃO E SCRAPING DE LEADS
    // ==========================================
    document.getElementById('btnStartMining')?.addEventListener('click', async () => {
        const nicho = document.getElementById('nichoInput').value;
        const cidade = document.getElementById('cidadeInput').value;

        if (!nicho || !cidade) return alert("Preencha Nicho e Cidade para a busca.");

        const btn = document.getElementById('btnStartMining');
        btn.innerText = "⏳ Extraindo dados do Maps...";
        btn.disabled = true;

        const sts = document.querySelector('.mining-status');
        sts.style.display = 'block';

        try {
            const citiesArray = cidade.split(',').map(c => c.trim()).filter(c => c.length > 0);
            const res = await fetch('/api/mineracao/start', { 
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ niche: nicho, cities: citiesArray })
            });
            const data = await res.json();
            
            if (data.success) {
                sts.innerHTML = '🚀 Mineração iniciada em background! Acompanhe o progresso acima.';
            } else {
                sts.innerHTML = '❌ Erro ao iniciar: ' + (data.error || 'Erro desconhecido');
            }
            
            btn.innerText = "🚀 Iniciar Mineração";
            btn.disabled = false;
            fetchData(); // reload table
        } catch (e) {
            btn.innerText = "🚀 Iniciar Mineração";
            btn.disabled = false;
        }
    });

    // ==========================================
    // HISTÓRICO DE CAMPANHAS
    // ==========================================
    let historyChartInstance = null;
    let allCampaigns = [];

    async function fetchCampaignNiches() {
        try {
            const res = await fetch('/api/scraping/history');
            const history = await res.json();
            const select = document.getElementById('tableTarget');
            if (select && Array.isArray(history)) {
                // Manter o padrão e adicionar os dinâmicos
                let html = '<option value="leads">Leads Principais (Manual)</option>';
                const niches = [...new Set(history.map(h => h.niche))];
                niches.forEach(n => {
                    html += `<option value="leads_gerais_${n.toLowerCase().replace(/\s+/g, '_')}">Mineração: ${n}</option>`;
                });
                select.innerHTML = html;
            }
        } catch (e) {}
    }

    if (btnOpenCampaignModal) {
        btnOpenCampaignModal.addEventListener('click', () => {
            fetchCampaignNiches();
            if (campaignModal) campaignModal.style.display = 'flex';
        });
    }

    async function fetchCampaignHistory() {
        try {
            const res = await fetch('/api/history');
            if (!res.ok) return;
            const data = await res.json();
            allCampaigns = data.reverse(); // Mais recente primeiro

            const select = document.getElementById('campaignSelect');
            if (!select) return;

            // Salvar seleção atual
            const currentSelection = select.value;

            if (allCampaigns.length === 0) {
                select.innerHTML = '<option value="">Nenhuma campanha encontrada. Inicie uma nova na Dashboard!</option>';
            } else {
                select.innerHTML = '<option value="">Selecione uma campanha executada...</option>';
                allCampaigns.forEach(c => {
                    const isRunning = c.status === 'Running' ? ' (Em andamento)' : '';
                    select.innerHTML += `<option value="${c.id}">${new Date(c.startDate).toLocaleString()} ${isRunning} - ${c.totalSent} contatos</option>`;
                });
            }

            if (currentSelection && allCampaigns.find(c => c.id === currentSelection)) {
                select.value = currentSelection;
                renderCampaignDashboard(currentSelection);
            }
        } catch (e) { console.error('History Fetch Error', e); }
    }

    function renderCampaignDashboard(id) {
        const dash = document.getElementById('campaignDashboard');
        const campaign = allCampaigns.find(c => c.id === id);
        if (!campaign) {
            dash.style.display = 'none';
            return;
        }

        dash.style.display = 'block';
        document.getElementById('histTotal').innerText = campaign.totalSent || 0;
        document.getElementById('histEmail').innerText = campaign.emailSent || 0;
        document.getElementById('histWa').innerText = campaign.waSent || 0;

        // Renderizar Logs
        const logsDiv = document.getElementById('historyLogs');
        logsDiv.innerHTML = campaign.logs && campaign.logs.length > 0
            ? campaign.logs.map(l => `<div style="margin-bottom:0.5rem; border-bottom:1px solid #333; padding-bottom:0.5rem;">${l}</div>`).join('')
            : 'Nenhum log gravado.';

        // Renderizar Gráfico
        const ctx = document.getElementById('historyChart');
        if (historyChartInstance) {
            historyChartInstance.data.datasets[0].data = [campaign.emailSent || 0, campaign.waSent || 0, campaign.errors || 0];
            historyChartInstance.update();
        } else {
            historyChartInstance = new Chart(ctx, {
                type: 'pie',
                data: {
                    labels: ['Sucessos E-mail', 'Sucessos WA', 'Erros / Falhas'],
                    datasets: [{
                        data: [campaign.emailSent || 0, campaign.waSent || 0, campaign.errors || 0],
                        backgroundColor: ['#6366f1', '#10b981', '#ef4444'],
                        borderWidth: 0,
                    }]
                },
                options: {
                    responsive: true,
                    maintainAspectRatio: false,
                    plugins: {
                        legend: { position: 'bottom', labels: { color: '#94a3b8', font: { family: 'Inter' } } }
                    }
                }
            });
        }
    }

    document.getElementById('campaignSelect')?.addEventListener('change', (e) => {
        renderCampaignDashboard(e.target.value);
    });

    document.getElementById('btnRefreshHistory')?.addEventListener('click', () => {
        fetchCampaignHistory();
    });

    // Chamadas iniciais
    fetchCampaignHistory();
    fetchData();
    getStatus();
    getLogs();

    // Loops de atualização
    setInterval(checkWaStatus, 3000);
    setInterval(updateMineracaoStatus, 5000);
    setInterval(getStatus, 1000); // Relógio de contagem regressiva ativado
    setInterval(getLogs, 3000);   // Logs em tempo real
    
    setInterval(() => {
        const histView = document.getElementById('historico');
        if (histView && histView.classList.contains('active')) {
            fetchCampaignHistory();
        }
        // Sempre atualizar dados da dashboard em background
        if (typeof fetchData === 'function') fetchData();
    }, 5000);
});
