require('dotenv').config();
const { Client, LocalAuth } = require('whatsapp-web.js');

const client = new Client({
    authStrategy: new LocalAuth(),
    puppeteer: {
        headless: true,
        args: ['--no-sandbox', '--disable-setuid-sandbox']
    }
});

client.on('ready', async () => {
    try {
        const chats = await client.getChats();
        console.log(`Total de chats: ${chats.length}`);
        chats.slice(0, 10).forEach(chat => {
            console.log(`Chat: ${chat.name} | ID: ${chat.id._serialized} | IsGroup: ${chat.isGroup}`);
        });
        process.exit(0);
    } catch (e) {
        console.error(e);
        process.exit(1);
    }
});

client.initialize();
