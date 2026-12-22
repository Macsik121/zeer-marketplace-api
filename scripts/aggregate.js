// --- scripts/aggregate.js ---
// Агрегатор результатов k6 для ЛР0.
// Читает все results/*.json (NDJSON формат k6 --out json),
// собирает все точки http_req_duration, считает p50/p95/p99 для каждого прогона,
// затем медиану по 3 прогонам.
//
// Запуск: node scripts/aggregate.js

const fs = require('fs');
const path = require('path');

const RESULTS_DIR = path.join(__dirname, '..', 'results');

function percentile(sortedValues, p) {
    if (!sortedValues.length) return null;
    const idx = Math.ceil(sortedValues.length * p) - 1;
    return sortedValues[Math.max(0, Math.min(idx, sortedValues.length - 1))];
}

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

function readK6NDJSON(filePath) {
    // Парсит NDJSON от k6 --out json, собирает все значения метрик
    const text = fs.readFileSync(filePath, 'utf8');
    const lines = text.split('\n').filter(Boolean);

    const durations = [];
    const fails = [];
    let reqCount = 0;
    let iterCount = 0;
    let dataReceived = 0;
    let dataSent = 0;

    for (const line of lines) {
        let obj;
        try { obj = JSON.parse(line); } catch { continue; }

        if (obj.type === 'Point') {
            if (obj.metric === 'http_req_duration') {
                durations.push(obj.data.value);
            }
            if (obj.metric === 'http_req_failed') {
                fails.push(obj.data.value);
            }
            if (obj.metric === 'http_reqs') {
                reqCount++;
            }
            if (obj.metric === 'iterations') {
                iterCount++;
            }
            if (obj.metric === 'data_received') {
                dataReceived += obj.data.value;
            }
            if (obj.metric === 'data_sent') {
                dataSent += obj.data.value;
            }
        }
    }

    // Сортируем для перцентилей
    durations.sort((a, b) => a - b);

    return {
        http_req_duration: {
            values: durations,
            p50: percentile(durations, 0.50),
            p90: percentile(durations, 0.90),
            p95: percentile(durations, 0.95),
            p99: percentile(durations, 0.99),
            avg: durations.length ? durations.reduce((a, b) => a + b, 0) / durations.length : null,
            count: durations.length,
        },
        http_req_failed: {
            rate: fails.length ? fails.reduce((a, b) => a + b, 0) / fails.length : 0,
            count: fails.length,
        },
        http_reqs: {
            count: reqCount,
        },
        iterations: {
            count: iterCount,
        },
        data_received: {
            total: dataReceived,
        },
        data_sent: {
            total: dataSent,
        },
    };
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

function aggregate() {
    const runs = findRuns();
    const aggregated = {};

    for (const [key, fileList] of Object.entries(runs)) {
        const runStats = [];

        for (const { file } of fileList) {
            const stats = readK6NDJSON(file);
            runStats.push(stats);
        }

        if (runStats.length === 0) continue;

        // Собираем медианы по прогонам
        const aggEntry = { runs: runStats.length, metrics: {} };

        // http_req_duration
        const p50s = runStats.map(s => s.http_req_duration.p50).filter(v => v != null);
        const p95s = runStats.map(s => s.http_req_duration.p95).filter(v => v != null);
        const p99s = runStats.map(s => s.http_req_duration.p99).filter(v => v != null);
        const avgs = runStats.map(s => s.http_req_duration.avg).filter(v => v != null);

        aggEntry.metrics.http_req_duration = {
            p50_median: median(p50s),
            p50_minmax: minMax(p50s),
            p95_median: median(p95s),
            p95_minmax: minMax(p95s),
            p99_median: median(p99s),
            p99_minmax: minMax(p99s),
            avg_median: median(avgs),
            count_median: median(runStats.map(s => s.http_req_duration.count)),
        };

        // http_req_failed
        const failRates = runStats.map(s => s.http_req_failed.rate);
        aggEntry.metrics.http_req_failed = {
            rate_median: median(failRates),
            rate_minmax: minMax(failRates),
        };

        // http_reqs
        const reqCounts = runStats.map(s => s.http_reqs.count);
        aggEntry.metrics.http_reqs = {
            count_median: median(reqCounts),
        };

        // iterations
        const iterCounts = runStats.map(s => s.iterations.count);
        aggEntry.metrics.iterations = {
            count_median: median(iterCounts),
        };

        // data_received / data_sent
        const dataRecv = runStats.map(s => s.data_received.total);
        const dataSent = runStats.map(s => s.data_sent.total);
        aggEntry.metrics.data_received = { total_median: median(dataRecv) };
        aggEntry.metrics.data_sent = { total_median: median(dataSent) };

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
        const dur = data.metrics.http_req_duration || {};
        const failed = data.metrics.http_req_failed || {};
        const reqs = data.metrics.http_reqs || {};

        const p50 = dur.p50_median !== null && dur.p50_median !== undefined
            ? `${dur.p50_median.toFixed(1)} [${(dur.p50_minmax[0] || 0).toFixed(1)}–${(dur.p50_minmax[1] || 0).toFixed(1)}]`
            : '—';
        const p95 = dur.p95_median != null ? dur.p95_median.toFixed(1) : '—';
        const p99 = dur.p99_median != null ? dur.p99_median.toFixed(1) : '—';
        const rps = reqs.count_median != null ? reqs.count_median.toFixed(0) : '—';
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
