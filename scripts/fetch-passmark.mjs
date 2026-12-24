#!/usr/bin/env node
/**
 * 从 PassMark CPU Benchmarks（cpubenchmark.net）抓取真实公开跑分，生成 web/passmark-data.js
 * ------------------------------------------------------------------
 * 数据来源：https://www.cpubenchmark.net/cpu-list/all （全品牌 CPU Mark 总榜，每日更新）
 * 详情补录：https://www.cpubenchmark.net/cpu.php?cpu=...&id=... （单线程分 / 核心线程 / 样本数）
 *
 * 用法：
 *   node scripts/fetch-passmark.mjs                 # 全量 CPU Mark + Top 250 详情
 *   node scripts/fetch-passmark.mjs --detail=500    # 指定详情抓取数
 *   node scripts/fetch-passmark.mjs --detail=0      # 只抓总榜，不抓详情
 *
 * 仅依赖 Node 18+ 内置 fetch，无第三方包。
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = path.join(ROOT, 'web', 'passmark-data.js');
const LIST_URL = 'https://www.cpubenchmark.net/cpu-list/all';
const DETAIL_URL = 'https://www.cpubenchmark.net/cpu.php?cpu=';
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36';

const arg = process.argv.find(a => a.startsWith('--detail='));
const DETAIL_LIMIT = arg ? Math.max(0, Number(arg.split('=')[1]) || 0) : 250;
const CONCURRENCY = 6;

function decodeHtml(s) {
  return String(s || '')
    .replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&nbsp;/g, ' ')
    .trim();
}
function brandOf(name) {
  if (/^Apple\b/i.test(name)) return 'Apple';
  if (/^AMD\b|^Athlon\b|^Opteron\b|^Ryzen\b|^EPYC\b/i.test(name)) return 'AMD';
  if (/Apple/i.test(name)) return 'Apple';
  if (/^Intel\b|^Xeon\b|^Core\b|^Pentium\b|^Celeron\b|^Atom\b/i.test(name)) return 'Intel';
  if (/Snapdragon|Qualcomm|Oryo/i.test(name)) return 'Qualcomm';
  if (/Dimensity|MediaTek|MTK/i.test(name)) return 'MediaTek';
  if (/Ampere|Altra/i.test(name)) return 'Ampere';
  if (/Hygon/i.test(name)) return 'Hygon';
  return 'Other';
}
async function fetchText(url, timeout = 30000) {
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), timeout);
  try {
    const res = await fetch(url, {
      headers: { 'User-Agent': UA, 'Accept': 'text/html,application/xhtml+xml,*/*;q=0.8', 'Accept-Language': 'en-US,en;q=0.9' },
      signal: ctl.signal
    });
    if (!res.ok) throw new Error('HTTP ' + res.status);
    return await res.text();
  } finally { clearTimeout(timer); }
}
function parseList(html) {
  const rows = html.match(/<tr id="cpu\d+">[\s\S]*?<\/tr>/g) || [];
  const out = [];
  for (const row of rows) {
    const idMatch = row.match(/<tr id="cpu(\d+)">/);
    const nameMatch = row.match(/<td><a href="([^"]+)">([^<]+)<\/a><\/td>/);
    const tds = row.match(/<td[^>]*>([\s\S]*?)<\/td>/g) || [];
    if (!idMatch || !nameMatch || tds.length < 3) continue;
    const name = decodeHtml(nameMatch[2]);
    const mark = Number(String(tds[1].replace(/<[^>]+>/g, '')).replace(/,/g, ''));
    const rank = Number(String(tds[2].replace(/<[^>]+>/g, '')).replace(/,/g, ''));
    if (!Number.isFinite(mark) || mark < 500) continue;
    if (name.length < 4 || /^\d{3}-[\dA-Z]+$/.test(name) || /^0x/i.test(name)) continue;
    out.push({
      id: 'pm-' + idMatch[1],
      name,
      brand: brandOf(name),
      mark,
      rank: Number.isFinite(rank) ? rank : null,
      detailUrl: 'https://www.cpubenchmark.net' + decodeHtml(nameMatch[1]).replace(/^\/cpu_lookup\.php/, '/cpu.php')
    });
  }
  out.sort((a, b) => b.mark - a.mark);
  // 去除 Passmark 中同型号不同写法的重复条目（保留最高分那条）
  const seen = new Set();
  const unique = [];
  for (const c of out) {
    const key = c.name.toLowerCase().replace(/[^a-z0-9]+/g, '');
    if (seen.has(key)) continue;
    seen.add(key);
    unique.push(c);
  }
  return unique;
}
function parseDetail(html) {
  const single = html.match(/Single Thread Rating<\/div>\s*<div[^>]*>\s*([\d,]+)\s*<\/div>/i);
  const samples = html.match(/<strong>Samples:<\/strong>\s*([\d,]+)/i);
  const cores = html.match(/contains\s+(\d+)\s+Cores?\s+and\s+(\d+)\s+Threads?/i)
    || html.match(/(\d+)\s+Cores,\s*(\d+)\s+Threads/i);
  return {
    single: single ? Number(single[1].replace(/,/g, '')) : null,
    samples: samples ? Number(samples[1].replace(/,/g, '')) : null,
    cores: cores ? Number(cores[1]) : null,
    threads: cores ? Number(cores[2]) : null
  };
}
async function mapLimit(items, limit, fn) {
  const out = new Array(items.length);
  let idx = 0;
  const workers = Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (idx < items.length) {
      const i = idx++;
      try { out[i] = await fn(items[i]); }
      catch (e) { out[i] = null; }
    }
  });
  await Promise.all(workers);
  return out;
}

async function main() {
  console.log('抓取 PassMark 全品牌 CPU Mark 总榜…');
  const listHtml = await fetchText(LIST_URL);
  const cpus = parseList(listHtml);
  console.log('  解析到 ' + cpus.length + ' 款可识别 CPU（CPU Mark ≥ 500）');

  const detailTargets = cpus.slice(0, DETAIL_LIMIT);
  let detailed = 0;
  if (detailTargets.length) {
    console.log('  补录 Top ' + detailTargets.length + ' 款的单线程分 / 核心线程 / 样本数（并发 ' + CONCURRENCY + '）…');
    const results = await mapLimit(detailTargets, CONCURRENCY, async (cpu, attempt = 0) => {
      try { return parseDetail(await fetchText(cpu.detailUrl, 20000)); }
      catch (e) {
        if (attempt < 1) {
          await new Promise(r => setTimeout(r, 400));
          return mapLimit([cpu], 1, c => fetchText(c.detailUrl, 20000).then(parseDetail))[0];
        }
        throw e;
      }
    });
    results.forEach((d, i) => {
      if (!d) return;
      detailed++;
      Object.assign(detailTargets[i], d);
    });
    console.log('  详情页成功补录 ' + detailed + ' 款');
  }

  const fetchedAt = new Date().toISOString().slice(0, 10);
  // 紧凑元组：[id, name, brand, cores, threads, mark, single, samples, rank]
  const compact = cpus.map(c => [
    c.id, c.name, c.brand, c.cores || null, c.threads || null,
    c.mark, c.single || null, c.samples || null, c.rank
  ]);
  const payload = {
    sourceName: 'PassMark CPU Benchmarks',
    sourceUrl: LIST_URL,
    fetchedAt,
    note: 'PassMark PerformanceTest 用户提交结果的平均值（每日更新）；单线程分与核心线程仅 Top ' + detailTargets.length + ' 款已补录。',
    benchmarks: [
      {
        key: 'passmarkMark', label: 'PassMark CPU Mark',
        short: 'CPU Mark', note: '多核综合性能 · PassMark 官方公开榜平均值（' + fetchedAt + ' 抓取）',
        sourceName: 'PassMark · CPU Mark 全榜', sourceUrl: LIST_URL
      },
      {
        key: 'passmarkSingle', label: 'PassMark 单线程',
        short: '单线程', note: '单核性能 · PassMark CPU 详情页（' + fetchedAt + ' 抓取，Top ' + detailTargets.length + ' 款）',
        sourceName: 'PassMark · 单线程榜', sourceUrl: 'https://www.cpubenchmark.net/singleThread.html'
      }
    ],
    cpus: compact
  };
  const code = '/* 由 scripts/fetch-passmark.mjs 自动抓取生成，请勿手工编辑；重新运行脚本即可更新 */\n'
    + 'window.PASSMARK_DATA = ' + JSON.stringify(payload) + ';\n';
  fs.writeFileSync(OUT, code, 'utf8');
  console.log('已写入 ' + path.relative(ROOT, OUT) + '（' + (Buffer.byteLength(code) / 1024).toFixed(1) + ' KB）');
  console.log('榜首：' + cpus[0].name + ' — ' + cpus[0].mark.toLocaleString('en-US')
    + (cpus[0].single ? ' / 单线程 ' + cpus[0].single.toLocaleString('en-US') : ''));
}

main().catch(e => { console.error('抓取失败：' + e.message); process.exit(1); });
