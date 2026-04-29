/* ==== KONFIGURASI ==== */
const SHEET_SCRIPT_ID = "AKfycbzI8pPn32lA9po9Q0B95Yg2HtCZHSJpRUpVKvMG-COJnv4iw6Usp_1J_2W9UQaeAPdx"; // ganti jika berubah
const SHEET_URL = `https://script.google.com/macros/s/AKfycbzI8pPn32lA9po9Q0B95Yg2HtCZHSJpRUpVKvMG-COJnv4iw6Usp_1J_2W9UQaeAPdx/exec`;
const FETCH_INTERVAL = 8000; // ms, tiap 8 detik
/* ===================== */

let rawData = []; // data mentah dari sheet
let today = new Date().toLocaleDateString('id-ID'); // misal 29/04/2026

/* ---------- Tema ---------- */
const body = document.body;
const themeBtn = document.getElementById('themeToggle');
themeBtn.addEventListener('click', () => {
    body.classList.toggle('dark');
    body.classList.toggle('light');
    themeBtn.textContent = body.classList.contains('dark') ? '☀️' : '🌙';
});

/* ---------- Tanggal di header ---------- */
document.getElementById('dateToday').textContent = today;

/* ---------- Inisialisasi Chart.js ---------- */
const gaugeOpts = (color, unit) => ({
    type: 'gauge',
    data: {
        datasets: [{
            value: 0,
            minValue: 0,
            maxValue: 100,
            backgroundColor: color,
            borderWidth: 2,
            needle: false
        }]
    },
    options: {
        rotation: -Math.PI,
        circumference: Math.PI,
        plugins: {
            legend: { display: false },
            tooltip: { enabled: false }
        },
        title: {
            display: true,
            text: unit,
            font: { size: 14 }
        }
    }
});

const tempGauge = new Chart(document.getElementById('gTemp'), gaugeOpts(getComputedStyle(document.body).getPropertyValue('--temp'), 'Temperature (°C)'));
const humGauge = new Chart(document.getElementById('gHum'), gaugeOpts(getComputedStyle(document.body).getPropertyValue('--hum'), 'Humidity (%)'));
const volGauge = new Chart(document.getElementById('gVol'), gaugeOpts(getComputedStyle(document.body).getPropertyValue('--vol'), 'Volume (m³)'));
const lvlGauge = new Chart(document.getElementById('gLevel'), gaugeOpts(getComputedStyle(document.body).getPropertyValue('--level'), 'Level (%)'));
const debitGauge = new Chart(document.getElementById('gDebit'), gaugeOpts(getComputedStyle(document.body).getPropertyValue('--debit'), 'Debit (L/s)'));

/* ---------- Line Charts (total) ---------- */
const ctxAll = document.getElementById('chartAll').getContext('2d');
const chartAll = new Chart(ctxAll, {
    type: 'line',
    data: { labels: [], datasets: [] },
    options: {
        responsive: true,
        interaction: { mode: 'index', intersect: false },
        stacked: false,
        plugins: { legend: { display: true } },
        scales: { x: { type: 'time', time: { unit: 'minute' } } }
    }
});

/* ---------- Individual Parameter Charts ---------- */
function createLineChart(id, label, color) {
    return new Chart(document.getElementById(id).getContext('2d'), {
        type: 'line',
        data: {
            labels: [], datasets: [{
                label, data: [], borderColor: color, fill: false, tension: 0.2
            }]
        },
        options: {
            responsive: true, interaction: { mode: 'index', intersect: false },
            scales: { x: { type: 'time', time: { unit: 'minute' } }, y: { beginAtZero: true } }
        }
    });
}
const chartTemp = createLineChart('chartTemp', 'Temperature (°C)', getComputedStyle(document.body).getPropertyValue('--temp'));
const chartHum = createLineChart('chartHum', 'Humidity (%)', getComputedStyle(document.body).getPropertyValue('--hum'));
const chartVol = createLineChart('chartVol', 'Volume (m³)', getComputedStyle(document.body).getPropertyValue('--vol'));
const chartLevel = createLineChart('chartLevel', 'Level (%)', getComputedStyle(document.body).getPropertyValue('--level'));
const chartDebit = createLineChart('chartDebit', 'Debit (L/s)', getComputedStyle(document.body).getPropertyValue('--debit'));

/* ---------- Fetch & Update ---------- */
async function fetchData() {
    try {
        const res = await fetch(SHEET_URL);
        const json = await res.json(); // array of objects
        rawData = json.filter(d => new Date(d.date).toLocaleDateString('id-ID') === today);
        updateDashboard();
    } catch (e) { console.error('fetch error', e); }
}
function updateDashboard() {
    if (!rawData.length) return;

    // --- update gauges (use latest entry) ---
    const latest = rawData[rawData.length - 1];
    tempGauge.data.datasets[0].value = Number(latest.temp);
    humGauge.data.datasets[0].value = Number(latest.hum);
    volGauge.data.datasets[0].value = Number(latest.volume);
    lvlGauge.data.datasets[0].value = Number(latest.level);
    // debit belum ada di sheet, nilai dummy 0
    debitGauge.data.datasets[0].value = 0;
    [tempGauge, humGauge, volGauge, lvlGauge, debitGauge].forEach(c => c.update());

    // --- compute stats ---
    const stats = {
        temp: rawData.map(d => +d.temp),
        hum: rawData.map(d => +d.hum),
        volume: rawData.map(d => +d.volume),
        level: rawData.map(d => +d.level),
        debit: rawData.map(d => 0) // placeholder
    };
    const tbody = document.querySelector('#statsTable tbody');
    tbody.innerHTML = '';
    const rows = [
        { name: 'Temperature', arr: stats.temp, color: 'var(--temp)' },
        { name: 'Humidity', arr: stats.hum, color: 'var(--hum)' },
        { name: 'Volume', arr: stats.volume, color: 'var(--vol)' },
        { name: 'Level', arr: stats.level, color: 'var(--level)' },
        { name: 'Debit', arr: stats.debit, color: 'var(--debit)' }
    ];
    rows.forEach(r => {
        const min = Math.min(...r.arr).toFixed(2);
        const max = Math.max(...r.arr).toFixed(2);
        const avg = (r.arr.reduce((a, b) => a + b, 0) / r.arr.length).toFixed(2);
        const tr = document.createElement('tr');
        tr.innerHTML = `<td style="color:${r.color}">${r.name}</td><td>${min}</td><td>${max}</td><td>${avg}</td>`;
        tbody.appendChild(tr);
    });

    // --- update line charts ---
    const timeLabels = rawData.map(d => new Date(d.timestamp));
    // All‑in‑one chart
    chartAll.data.labels = timeLabels;
    chartAll.data.datasets = [
        { label: 'Temp (°C)', data: stats.temp, borderColor: 'var(--temp)', fill: false },
        { label: 'Hum (%)', data: stats.hum, borderColor: 'var(--hum)', fill: false },
        { label: 'Vol (m³)', data: stats.volume, borderColor: 'var(--vol)', fill: false },
        { label: 'Level (%)', data: stats.level, borderColor: 'var(--level)', fill: false }
    ];
    chartAll.update();

    // Individual charts
    const single = [
        { chart: chartTemp, data: stats.temp },
        { chart: chartHum, data: stats.hum },
        { chart: chartVol, data: stats.volume },
        { chart: chartLevel, data: stats.level },
        { chart: chartDebit, data: stats.debit }
    ];
    single.forEach(s => {
        s.chart.data.labels = timeLabels;
        s.chart.data.datasets[0].data = s.data;
        s.chart.update();
    });
}

/* ---------- Initial load & interval ---------- */
fetchData();
setInterval(fetchData, FETCH_INTERVAL);
