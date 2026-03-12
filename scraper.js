const puppeteer = require('puppeteer');
const axios = require('axios');
const cheerio = require('cheerio');

async function scrapeGoogleMaps(niche, city, maxResults = 20) {
    const browser = await puppeteer.launch({
        headless: "new",
        args: ['--no-sandbox', '--disable-setuid-sandbox']
    });
    const page = await browser.newPage();
    
    // Configurar viewport para evitar mobile rendering
    await page.setViewport({ width: 1200, height: 800 });

    const searchUrl = `https://www.google.com/maps/search/${encodeURIComponent(niche + ' em ' + city)}`;
    console.log(`🔍 Navegando para: ${searchUrl}`);
    
    await page.goto(searchUrl, { waitUntil: 'networkidle2' });

    const leads = [];
    
    try {
        // Rolar o sidebar conforme necessário para encontrar o número desejado de leads
        const links = await page.evaluate(async (targetCount) => {
            const sidebar = document.querySelector('div[role="feed"]');
            if (sidebar) {
                let currentLinks = [];
                let scrollAttempts = 0;
                
                while (currentLinks.length < targetCount && scrollAttempts < 25) {
                    sidebar.scrollTop = sidebar.scrollHeight;
                    await new Promise(r => setTimeout(r, 2000));
                    
                    const elements = document.querySelectorAll('a.hfpxzc');
                    currentLinks = Array.from(elements).map(el => el.href);
                    scrollAttempts++;
                }
                return currentLinks;
            }
            // Caso não tenha feed (como quando só há 1 resultado), tenta pegar os links diretos
            const elements = document.querySelectorAll('a.hfpxzc');
            return Array.from(elements).map(el => el.href);
        }, maxResults);

        console.log(`🎯 Encontrados ${links.length} links potenciais.`);

        for (let i = 0; i < Math.min(links.length, maxResults); i++) {
            try {
                await page.goto(links[i], { waitUntil: 'load', timeout: 30000 });
                await new Promise(r => setTimeout(r, 1000));

                const leadData = await page.evaluate(() => {
                    const getText = (selector) => {
                        const el = document.querySelector(selector);
                        return el ? el.innerText.trim() : null;
                    };

                    // Seletores comuns do Google Maps (podem mudar)
                    const title = document.querySelector('h1.DUwDvf')?.innerText || 'Empresa desconhecida';
                    const address = document.querySelector('button[data-item-id="address"]')?.innerText || 'Não encontrado';
                    const phone = document.querySelector('button[data-item-id^="phone:tel:"]')?.innerText || 'Não encontrado';
                    const website = document.querySelector('a[data-item-id="authority"]')?.href || 'Não encontrado';
                    const rating = document.querySelector('span.ceNzR')?.innerText || '0';

                    return {
                        nome: title,
                        endereco: address.replace(/[^\w\s,\-\(\)àáâãéèêíïóôõöúçÀÁÂÃÉÈÊÍÏÓÔÕÖÚÇ]/g, '').trim(),
                        telefone: phone.replace(/[^\d\(\)\-\+\s]/g, '').trim(),
                        site: website
                    };
                });

                // Tentar buscar e-mail no site se houver site
                if (leadData.site && leadData.site !== 'Não encontrado') {
                    console.log(`🌐 Buscando e-mail no site: ${leadData.site}`);
                    leadData.email = await findEmailOnSite(leadData.site);
                } else {
                    leadData.email = 'Não encontrado';
                }

                leads.push(leadData);
                console.log(`✅ Lead extraído: ${leadData.nome}`);

            } catch (err) {
                console.error(`❌ Erro ao extrair link ${i}:`, err.message);
            }
        }

    } catch (err) {
        console.error("❌ Erro durante o scraping:", err.message);
    } finally {
        await browser.close();
    }

    return leads;
}

async function findEmailOnSite(url) {
    try {
        const response = await axios.get(url, { timeout: 10000, headers: { 'User-Agent': 'Mozilla/5.0' } });
        const $ = cheerio.load(response.data);
        const bodyContent = $('body').text();
        
        // Regex básica para e-mail
        const emailRegex = /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g;
        const matches = bodyContent.match(emailRegex);
        
        if (matches && matches.length > 0) {
            // Filtrar emails genéricos ou inválidos se necessário
            const filtered = matches.filter(email => !email.includes('sentry') && !email.endsWith('.png') && !email.endsWith('.jpg'));
            return filtered.length > 0 ? filtered[0] : 'Não encontrado';
        }
        
        // Se não achou na home, tentar barra de contato (simples)
        const contactLink = $('a').filter((i, el) => {
            const text = $(el).text().toLowerCase();
            return text.includes('contato') || text.includes('contact');
        }).attr('href');

        if (contactLink) {
            const fullContactUrl = contactLink.startsWith('http') ? contactLink : (url.endsWith('/') ? url + contactLink : url + '/' + contactLink);
            const contactRes = await axios.get(fullContactUrl, { timeout: 5000 });
            const $c = cheerio.load(contactRes.data);
            const contactMatches = $c('body').text().match(emailRegex);
            if (contactMatches && contactMatches.length > 0) return contactMatches[0];
        }

    } catch (err) {
        // Silenciosamente falha
    }
    return 'Não encontrado';
}

module.exports = { scrapeGoogleMaps };
