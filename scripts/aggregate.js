// --- scripts/aggregate.js ---
// Агрегатор результатов k6 для ЛР0.
// Читает все results/*.json, вычисляет медианы по 3 прогонам и сохраняет
// в results/aggregated.json + results/table.md (таблица для baseline-results.md).
//
// Запуск: node scripts/aggregate.js

const fs = require('fs');
const path = require('path');

const RESULTS_DIR = path.join(__dirname, '..', 'results');

// Метрики, которые нас интересуют из k6 JSON
const INTERESTING_METRICS = [
    'http_req_duration',
    'http_req_failed',
    'http_reqs',
    'iterations',
    'data_received',
    'data_sent',
];

function median(values) {
    if (!values.length) return null;
    const sorted = [...values].sort((a, b) => a - b);
    const mid = Math.floor(sorted.length / 2);
    return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

function minMax(values) {
    if (!values.length) return [null, null];
    return [Math.min(...values), Math.max(...values)];
}

function readK6Summary(filePath) {
    // k6 --out json пишет NDJSON: по одной метрике на строку.
    // Нас интересуют строки type=Metric (описание) и type=Point (значения).
    // Но проще взять финальную сводку из конца вывода, если запускать k6 с --summary-export.
    // Здесь — читаем summary-export формат (объект с метриками).
    const text = fs.readFileSync(filePath, 'utf8');
    const lines = text.split('\n').filter(Boolean);

    const metrics = {};

    for (const line of lines) {
        let obj;
        try { obj = JSON.parse(line); } catch { continue; }

        if (obj.type === 'Metric' && obj.data && INTERESTING_METRICS.includes(obj.data.name)) {
            metrics[obj.data.name] = { type: obj.data.type, contains: obj.data.contains, values: {} };
        }

        if (obj.type === 'Point' && INTERESTING_METRICS.includes(obj.metric)) {
            // точки нам не нужны для медианы по прогонам — мы агрегируем финальную сводку каждого прогона
        }
    }

    return metrics;
}

function readK6SummaryExport(filePath) {
    // Если запускали с --summary-export, файл — это обычный JSON
    try {
        return JSON.parse(fs.readFileSync(filePath, 'utf8'));
    } catch {
        return null;
    }
}

function findRuns() {
    const files = fs.readdirSync(RESULTS_DIR);
    const runs = {}; // { "s1-read/medium": ["s1-read-medium-run1.json", ...] }

    for (const file of files) {
        const m = file.match(/^(s\d-(?:read|write|mixed))-(low|medium|high)-run(\d+)\.json$/);
        if (!m) continue;
        const key = `${m[1]}/${m[2]}`;
        if (!runs[key]) runs[key] = [];
        runs[key].push({ file: path.join(RESULTS_DIR, file), runIndex: Number(m[3]) });
    }

    for (const key of Object.keys(runs)) {
        runs[key].sort((a, b) => a.runIndex - b.runIndex);
    }

    return runs;
}

function extractStats(summaryJson) {
    // summary-export формат k6: { metrics: { http_req_duration: { values: { avg, min, med, max, 'p(90)', 'p(95)', 'p(99)' } }, ... } }
    if (!summaryJson || !summaryJson.metrics) return null;

    const out = {};
    for (const name of INTERESTING_METRICS) {
        const m = summaryJson.metrics[name];
        if (!m) continue;
        out[name] = m.values || m;
    }
    return out;
}

function aggregate() {
    const runs = findRuns();
    const aggregated = {};

    for (const [key, fileList] of Object.entries(runs)) {
        const runStats = [];

        for (const { file } of fileList) {
            // Пробуем summary-export (если запускали с --summary-export=...)
            let stats = readK6SummaryExport(file);

            // Иначе — парсим NDJSON и берём последнее значение каждой метрики (кумулятивное)
            if (!stats) {
                const text = fs.readFileSync(file, 'utf8');
                const lines = text.split('\n').filter(Boolean);
                const lastMetrics = {};

                for (const line of lines) {
                    let obj;
                    try { obj = JSON.parse(line); } catch { continue; }
                    if (obj.type === 'Point' && INTERESTING_METRICS.includes(obj.metric)) {
                        // Берём последнее значение каждой метрики (в конце прогона оно кумулятивное)
                        lastMetrics[obj.metric] = obj.data;
                    }
                }

                // Формируем псевдо-summary
                stats = { metrics: {} };
                for (const [name, data] of Object.entries(lastMetrics)) {
                    stats.metrics[name] = { values: data.value !== undefined ? { avg: data.value } : data };
                }
            }

            const extracted = extractStats(stats);
            if (extracted) runStats.push(extracted);
        }

        if (runStats.length === 0) continue;

        // Собираем медианы по прогонам
        const aggEntry = { runs: runStats.length, metrics: {} };

        const metricNames = new Set();
        for (const rs of runStats) Object.keys(rs).forEach((k) => metricNames.add(k));

        for (const name of metricNames) {
            const p50s = [];
            const p95s = [];
            const p99s = [];
            const avgs = [];
            const counts = [];
            const failsRates = [];

            for (const rs of runStats) {
                const v = rs[name];
                if (!v) continue;

                if (v.med !== undefined) p50s.push(v.med);
                if (v['p(95)'] !== undefined) p95s.push(v['p(95)']);
                if (v['p(99)'] !== undefined) p99s.push(v['p(99)']);
                if (v.avg !== undefined) avgs.push(v.avg);
                if (v.count !== undefined) counts.push(v.count);
                if (v.rate !== undefined) failsRates.push(v.rate);
            }

            aggEntry.metrics[name] = {
                p50_median: median(p50s),
                p50_minmax: minMax(p50s),
                p95_median: median(p95s),
                p95_minmax: minMax(p95s),
                p99_median: median(p99s),
                p99_minmax: minMax(p99s),
                avg_median: median(avgs),
                count_median: median(counts),
                rate_median: median(failsRates),
            };
        }

        aggregated[key] = aggEntry;
    }

    return aggregated;
}

function renderTable(agg) {
    const lines = [];
    lines.push('| Сценарий | Уровень | Прогонов | p50 med [min–max], ms | p95 med, ms | p99 med, ms | RPS | Error % |');
    lines.push('|---|---|---|---|---|---|---|---|');

    for (const [key, data] of Object.entries(agg)) {
        const [scenario, level] = key.split('/');
        const dur = data.metrics['http_req_duration'] || {};
        const failed = data.metrics['http_req_failed'] || {};
        const reqs = data.metrics['http_reqs'] || {};

        const p50 = dur.p50_median !== null && dur.p50_median !== undefined
            ? `${dur.p50_median.toFixed(1)} [${(dur.p50_minmax[0] || 0).toFixed(1)}–${(dur.p50_minmax[1] || 0).toFixed(1)}]`
            : '—';
        const p95 = dur.p95_median != null ? dur.p95_median.toFixed(1) : '—';
        const p99 = dur.p99_median != null ? dur.p99_median.toFixed(1) : '—';
        const rps = reqs.rate_median != null ? reqs.rate_median.toFixed(2) : '—';
        const errRate = failed.rate_median != null ? (failed.rate_median * 100).toFixed(2) : '—';

        lines.push(`| ${scenario} | ${level} | ${data.runs} | ${p50} | ${p95} | ${p99} | ${rps} | ${errRate} |`);
    }

    return lines.join('\n');
}

function main() {
    if (!fs.existsSync(RESULTS_DIR)) {
        console.error(`Results dir not found: ${RESULTS_DIR}`);
        console.error('Run scripts/run-baseline.ps1 first.');
        process.exit(1);
    }

    console.log('Aggregating results...');
    const agg = aggregate();

    if (Object.keys(agg).length === 0) {
        console.error('No k6 JSON results found. Check file naming: <scenario>-<level>-run<N>.json');
        process.exit(1);
    }

    const jsonOut = path.join(RESULTS_DIR, 'aggregated.json');
    fs.writeFileSync(jsonOut, JSON.stringify(agg, null, 2), 'utf8');
    console.log(`Saved: ${jsonOut}`);

    const tableMd = renderTable(agg);
    const mdOut = path.join(RESULTS_DIR, 'table.md');
    fs.writeFileSync(mdOut, tableMd, 'utf8');
    console.log(`Saved: ${mdOut}`);

    console.log('\n' + tableMd);
}

main();
