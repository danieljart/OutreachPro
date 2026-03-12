const { createClient } = require('@supabase/supabase-js');
require('dotenv').config();

const supabase = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_KEY);

async function check() {
    console.log('--- Checking Supabase ---');
    console.log('URL:', process.env.SUPABASE_URL);
    
    // Check tables
    const checkTable = async (name) => {
        try {
            const { data, error } = await supabase.from(name).select('id').limit(1);
            if (error) console.log(`Table ${name}: MISSING or ERROR (${error.message})`);
            else console.log(`Table ${name}: OK`);
        } catch (e) {
            console.log(`Table ${name}: EXCEPTION (${e.message})`);
        }
    };

    await checkTable('leads_gerais');
    await checkTable('scraping_history');
    await checkTable('campaign_history');

    // Check buckets
    try {
        const { data: buckets, error: bucketsError } = await supabase.storage.listBuckets();
        if (bucketsError) console.log('Buckets Error:', bucketsError.message);
        else {
            console.log('Buckets:', buckets.map(b => b.name).join(', '));
            const hasSessions = buckets.some(b => b.name === 'whatsapp-sessions');
            console.log('Bucket whatsapp-sessions:', hasSessions ? 'OK' : 'MISSING');
        }
    } catch (e) {
        console.log('Buckets EXCEPTION:', e.message);
    }
}

check();
