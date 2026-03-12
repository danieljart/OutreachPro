require('dotenv').config();
const { createClient } = require('@supabase/supabase-js');
const supabase = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_KEY);

(async () => {
    const { data, error } = await supabase.from('leads_cenografia').select('*').limit(1);
    if (error) {
        console.log('ERROR:', error.message);
    } else {
        console.log('COLUMNS:', Object.keys(data[0] || {}));
    }
    process.exit(0);
})();
