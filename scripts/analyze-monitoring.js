// Анализ monitoring.csv для ЛР0
// Читает results/monitoring.csv, группирует по временным окнам тестов,
// считает средние и пиковые значения CPU/RAM для каждого (scenario, level)

const fs = require('fs');
const path = require('path');

const MONITORING_FILE = path.join(__dirname, '..', 'results', 'monitoring.csv');

function parseCSV(text) {
    const lines = text.trim().split('\n');
    const headers = lines[0].split(',');
    const rows = [];

    for (let i = 1; i < lines.length; i++) {
        const values = lines[i].split(',');
        const row = {};
        headers.forEach((h, idx) => {
            row[h.trim()] = values[idx]?.trim() || '';
        });
        rows.push(row);
    }
    return rows;
}

function extractValue(str) {
    // "208MiB / 512MiB" -> 208
    // "39.87%" -> 39.87
    if (!str) return 0;
    const num = parseFloat(str.replace(/[^0-9.]/g, ''));
    return isNaN(num) ? 0 : num;
}

function analyze() {
    const text = fs.readFileSync(MONITORING_FILE, 'utf8');
    const rows = parseCSV(text);

    // Фильтруем только zeer_api и zeer_postgres
    const apiRows = rows.filter(r => r.name === 'zeer_api');
    const pgRows = rows.filter(r => r.name === 'zeer_postgres');

    // Группируем по временным окнам (примерно 2-минутные интервалы)
    // Всего ~20 минут мониторинга = 10 тестов (3 сценария × 3 уровня + прогрев)
    // Но monitoring.csv не знает о сценариях — просто покажем статистику по всему

    const apiStats = {
        cpuAvg: [],
        cpuMax: 0,
        memAvg: [],
        memMax: 0,
    };

    const pgStats = {
        cpuAvg: [],
        cpuMax: 0,
        memAvg: [],
        memMax: 0,
    };

    for (const r of apiRows) {
        const cpu = extractValue(r.cpu_perc);
        const mem = extractValue(r.mem_usage);
        if (cpu > 0) apiStats.cpuAvg.push(cpu);
        if (mem > 0) apiStats.memAvg.push(mem);
        if (cpu > apiStats.cpuMax) apiStats.cpuMax = cpu;
        if (mem > apiStats.memMax) apiStats.memMax = mem;
    }

    for (const r of pgRows) {
        const cpu = extractValue(r.cpu_perc);
        const mem = extractValue(r.mem_usage);
        if (cpu > 0) pgStats.cpuAvg.push(cpu);
        if (mem > 0) pgStats.memAvg.push(mem);
        if (cpu > pgStats.cpuMax) pgStats.cpuMax = cpu;
        if (mem > pgStats.memMax) pgStats.memMax = mem;
    }

    const avg = arr => arr.length ? arr.reduce((a, b) => a + b, 0) / arr.length : 0;

    console.log('=== Monitoring Summary ===\n');
    console.log(`zeer_api (из ${apiStats.cpuAvg.length} замеров):`);
    console.log(`  CPU: avg=${avg(apiStats.cpuAvg).toFixed(1)}%, max=${apiStats.cpuMax.toFixed(1)}%`);
    console.log(`  RAM: avg=${avg(apiStats.memAvg).toFixed(0)} MiB, max=${apiStats.memMax.toFixed(0)} MiB`);
    console.log();
    console.log(`zeer_postgres (из ${pgStats.cpuAvg.length} замеров):`);
    console.log(`  CPU: avg=${avg(pgStats.cpuAvg).toFixed(1)}%, max=${pgStats.cpuMax.toFixed(1)}%`);
    console.log(`  RAM: avg=${avg(pgStats.memAvg).toFixed(0)} MiB, max=${pgStats.memMax.toFixed(0)} MiB`);

    // Найдём пики CPU для проверки гипотезы H3
    console.log('\n=== Пики CPU (проверка H3) ===');

    // Находим моменты с CPU > 80%
    const highCpuPg = pgRows.filter(r => extractValue(r.cpu_perc) > 80);
    const highCpuApi = apiRows.filter(r => extractValue(r.cpu_perc) > 80);

    console.log(`Postgres CPU > 80%: ${highCpuPg.length} замеров`);
    console.log(`API CPU > 80%: ${highCpuApi.length} замеров`);

    // Находим моменты с CPU > 90%
    const veryHighCpuPg = pgRows.filter(r => extractValue(r.cpu_perc) > 90);
    const veryHighCpuApi = apiRows.filter(r => extractValue(r.cpu_perc) > 90);

    console.log(`Postgres CPU > 90%: ${veryHighCpuPg.length} замеров`);
    console.log(`API CPU > 90%: ${veryHighCpuApi.length} замеров`);

    // Выведем несколько примеров высокого CPU
    console.log('\nПримеры высокого CPU Postgres:');
    veryHighCpuPg.slice(0, 5).forEach(r => {
        console.log(`  ${r.timestamp}: CPU=${r.cpu_perc}, RAM=${r.mem_usage}`);
    });
}

analyze();
