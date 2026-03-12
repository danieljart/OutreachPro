const { createClient } = require('@supabase/supabase-js');
require('dotenv').config();

const supabase = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_KEY);

async function createBucket() {
    console.log('--- Creating WhatsApp Sessions Bucket (Simple) ---');
    try {
        const { data, error } = await supabase.storage.createBucket('whatsapp-sessions', {
            public: true
        });
        if (error) console.log('Error creating bucket:', error.message);
        else console.log('Bucket created successfully:', data);
    } catch (e) {
        console.log('Exception creating bucket:', e.message);
    }
}

createBucket();
