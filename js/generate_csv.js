const fs = require('fs');
const path = require('path');

function generateSyntheticCSV(state, n_samples = 200, seed = 42) {
    const f_map = { alert: 0.2, mild: 0.55, severe: 0.85 };
    const f = f_map[state];

    // Simple pseudo-random generator
    let _seed = seed;
    function random() {
        var x = Math.sin(_seed++) * 10000;
        return x - Math.floor(x);
    }
    
    // Normal distribution approximation using Box-Muller
    function randomNormal(mean, stdDev) {
        const u = 1 - random(); 
        const v = random();
        const z = Math.sqrt( -2.0 * Math.log( u ) ) * Math.cos( 2.0 * Math.PI * v );
        return z * stdDev + mean;
    }

    const clip = (val, min, max) => Math.max(min, Math.min(max, val));

    let rows = [];
    rows.push('timestamp,hr,rmssd,sdnn,pnn50,lf_hf,eda,fatigue_state,fatigue_score');

    for (let i = 0; i < n_samples; i++) {
        let mins = Math.floor(i / 2);
        let secs = (i % 2) * 30;
        let ts = `00:${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
        
        let hr = clip(65 + f * 22 + randomNormal(0, 2), 40, 200);
        let rmssd = clip(52 - f * 36 + randomNormal(0, 3), 2, 150);
        let sdnn = clip(62 - f * 38 + randomNormal(0, 4), 2, 200);
        let pnn50 = clip(32 - f * 28 + randomNormal(0, 2), 0, 100);
        let lf_hf = clip(1.2 + f * 2.8 + randomNormal(0, 0.1), 0.1, 20);
        let eda = clip(3.5 + f * 7.0 + randomNormal(0, 0.5), 0.1, 30);
        let score = clip(f + randomNormal(0, 0.05), 0, 1);

        rows.push(`${ts},${hr},${rmssd},${sdnn},${pnn50},${lf_hf},${eda},${state},${score}`);
    }

    return rows.join('\n');
}

function generate8hFlight() {
    const n = 960;
    let _seed = 123;
    function random() {
        var x = Math.sin(_seed++) * 10000;
        return x - Math.floor(x);
    }
    function randomNormal(mean, stdDev) {
        const u = 1 - random(); 
        const v = random();
        const z = Math.sqrt( -2.0 * Math.log( u ) ) * Math.cos( 2.0 * Math.PI * v );
        return z * stdDev + mean;
    }
    const clip = (val, min, max) => Math.max(min, Math.min(max, val));

    let rows = [];
    rows.push('timestamp,hr,rmssd,sdnn,pnn50,lf_hf,eda,fatigue_state,fatigue_score');

    for (let i = 0; i < n; i++) {
        let hr_h = Math.floor(i / 120);
        let mins = Math.floor(i / 2) % 60;
        let secs = (i % 2) * 30;
        let ts = `${hr_h.toString().padStart(2, '0')}:${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
        
        let base_f = 0.1 + (0.8 * (i / n)) + randomNormal(0, 0.05);
        base_f = clip(base_f, 0.05, 0.95);

        let hr = clip(65 + base_f * 22 + randomNormal(0, 2), 40, 200);
        let rmssd = clip(52 - base_f * 36 + randomNormal(0, 3), 2, 150);
        let sdnn = clip(62 - base_f * 38 + randomNormal(0, 4), 2, 200);
        let pnn50 = clip(32 - base_f * 28 + randomNormal(0, 2), 0, 100);
        let lf_hf = clip(1.2 + base_f * 2.8 + randomNormal(0, 0.1), 0.1, 20);
        let eda = clip(3.5 + base_f * 7.0 + randomNormal(0, 0.5), 0.1, 30);
        
        let state = base_f < 0.38 ? 'alert' : (base_f < 0.65 ? 'mild' : 'severe');

        rows.push(`${ts},${hr},${rmssd},${sdnn},${pnn50},${lf_hf},${eda},${state},${base_f}`);
    }

    return rows.join('\n');
}

const dataDir = path.join(__dirname, '../data');
if (!fs.existsSync(dataDir)) {
    fs.mkdirSync(dataDir, { recursive: true });
}

['alert', 'mild', 'severe'].forEach(state => {
    const csv = generateSyntheticCSV(state);
    fs.writeFileSync(path.join(dataDir, `physio_${state}.csv`), csv);
    console.log(`Generated physio_${state}.csv`);
});

const flight8h = generate8hFlight();
fs.writeFileSync(path.join(dataDir, `flight_8h.csv`), flight8h);
console.log(`Generated flight_8h.csv`);
