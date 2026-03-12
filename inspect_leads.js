const { createClient } = require('@supabase/supabase-js');
require('dotenv').config();

const supabase = createClient(
    process.env.SUPABASE_URL,
    process.env.SUPABASE_KEY
);

async function inspect() {
    const { data, error } = await supabase
        .from('leads_cenografia')
        .select('*')
        .limit(1);

    if (error) {
        console.error(error);
        return;
    }

    if (data && data.length > 0) {
        console.log("Colunas encontradas:", Object.keys(data[0]));
        console.log("Amostra de Lead:", data[0]);
    } else {
        console.log("Nenhum lead encontrado na tabela leads_cenografia.");
    }
}

inspect();
