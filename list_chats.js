const { Client, LocalAuth } = require('whatsapp-web.js');
const qrcode = require('qrcode-terminal');

const client = new Client({
    authStrategy: new LocalAuth(),
    puppeteer: {
        headless: true,
        args: ['--no-sandbox', '--disable-setuid-sandbox']
    }
});

client.on('ready', async () => {
    console.log('CLIENT_READY');
    const chats = await client.getChats();
    console.log('--- RECENT CHATS ---');
    chats.slice(0, 5).forEach(chat => {
        console.log(`- ${chat.name || chat.id._serialized} (${chat.unreadCount} unread)`);
    });
    process.exit(0);
});

client.on('auth_failure', msg => {
    console.error('AUTHENTICATION FAILURE', msg);
    process.exit(1);
});

client.initialize();

// Timeout after 30s
setTimeout(() => {
    console.error('TIMED OUT');
    process.exit(1);
}, 30000);
