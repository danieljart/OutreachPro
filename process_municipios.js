
const fs = require('fs');
const path = require('path');

const csvPath = path.join(__dirname, 'municipios.csv');
const outPath = path.join(__dirname, 'municipios.json');

function processCSV() {
    try {
        const content = fs.readFileSync(csvPath, 'latin1'); // Likely latin1 given the characters seen
        const lines = content.split('\n');
        const headers = lines[0].split(',');
        
        // Find indices
        const nameIdx = headers.indexOf('nome');
        const latIdx = headers.indexOf('latitude');
        const lngIdx = headers.indexOf('longitude');
        const ufIdx = headers.indexOf('codigo_uf'); 

        // UF mapping (simulated since we only have code_uf)
        // Actually, looking at the previous output: 52 is GO, 31 is MG, 15 is PA (Abaetetuba), 23 is CE, 29 is BA, 41 is PR.
        const ufMap = {
            '11': 'RO', '12': 'AC', '13': 'AM', '14': 'RR', '15': 'PA', '16': 'AP', '17': 'TO',
            '21': 'MA', '22': 'PI', '23': 'CE', '24': 'RN', '25': 'PB', '26': 'PE', '27': 'AL', '28': 'SE', '29': 'BA',
            '31': 'MG', '32': 'ES', '33': 'RJ', '35': 'SP',
            '41': 'PR', '42': 'SC', '43': 'RS',
            '50': 'MS', '51': 'MT', '52': 'GO', '53': 'DF'
        };

        const result = {};

        for (let i = 1; i < lines.length; i++) {
            const cols = lines[i].split(',');
            if (cols.length < headers.length) continue;

            const name = cols[nameIdx]?.trim();
            const lat = cols[latIdx]?.trim();
            const lng = cols[lngIdx]?.trim();
            const ufCode = cols[ufIdx]?.trim();
            const uf = ufMap[ufCode] || '??';

            if (name && lat && lng) {
                // Key format: "City, UF"
                const key = `${name}, ${uf}`.toLowerCase();
                const simpleKey = name.toLowerCase(); // Fallback
                
                result[key] = { lat, lng, name, uf };
                if (!result[simpleKey]) result[simpleKey] = { lat, lng, name, uf };
            }
        }

        fs.writeFileSync(outPath, JSON.stringify(result, null, 2));
        console.log(`✅ Processado ${Object.keys(result).length} entradas para municipios.json`);
    } catch (e) {
        console.error("Erro ao processar CSV:", e);
    }
}

processCSV();
