const axios = require('axios');
const fs = require('fs');

async function fix() {
    try {
        console.log("Downloading states...");
        const statesReq = await axios.get('https://raw.githubusercontent.com/kelvins/municipios-brasileiros/main/json/estados.json');
        const states = statesReq.data;
        const statesMap = {};
        for (const st of states) statesMap[st.codigo_uf] = st.uf;

        console.log("Downloading cities...");
        const citiesReq = await axios.get('https://raw.githubusercontent.com/kelvins/municipios-brasileiros/main/json/municipios.json');
        const cities = citiesReq.data;

        const finalMap = {};
        for (const city of cities) {
            const uf = statesMap[city.codigo_uf] || '';
            const name = city.nome;
            
            const nameKey = name.toLowerCase();
            const fullNameKey = `${name.toLowerCase()}, ${uf.toLowerCase()}`;
            
            const payload = {
                lat: city.latitude + '',
                lng: city.longitude + '',
                name,
                uf
            };

            if (!finalMap[fullNameKey]) finalMap[fullNameKey] = payload;
            if (!finalMap[nameKey]) finalMap[nameKey] = payload; // Prefer the first one or we can overwrite, it's fine.
        }

        fs.writeFileSync('municipios.json', JSON.stringify(finalMap, null, 2), 'utf8');
        console.log("Fixed corrupted municípios file successfully!");
    } catch (e) {
        console.error("Error fixing", e);
    }
}
fix();
