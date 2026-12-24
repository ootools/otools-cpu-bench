/**
 * CPU 性能天梯榜 · 交互逻辑（纯前端，无构建依赖）
 * ------------------------------------------------------------------
 * 功能：多榜切换、型号模糊搜索、排序、勾选横向对比、本机速测、数据导入导出。
 * 运行：OTools 插件 webview（file:// 或 devUrl），也可直接在浏览器打开预览。
 */
(function (global) {
  'use strict';

  var BUILTIN = mergePassmark(global.CPU_BENCH_DATA);
  var STORE_KEY = 'otools-cpu-bench:custom-data-v1';
  var HISTORY_KEY = 'otools-cpu-bench:compare-history-v1';
  var MAX_COMPARE = 6;
  var MAX_HISTORY = 30;

  var state = {
    data: loadData(),
    benchKey: 'gb6Multi',
    query: '',
    sortField: 'score', // 'score' | 'rank' | 'name'
    sortDir: 'desc',
    selected: [],
    baselineId: null,
    compareView: 'bars' // 'bars' | 'matrix'
  };

  var el = {};
  var toastTimer = null;

  // ---------------------------------------------------------------- 工具
  function $(id) { return document.getElementById(id); }
  function escapeHtml(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }
  function formatNumber(n) {
    return typeof n === 'number' ? n.toLocaleString('en-US') : '—';
  }
  function normalize(s) {
    return String(s || '').toLowerCase().replace(/[^a-z0-9\u4e00-\u9fa5]+/g, '');
  }
  function makeAliases(name) {
    var cleaned = String(name || '').toLowerCase()
      .replace(/\b(intel|amd|apple|qualcomm|mediatek|google|core|ryzen|threadripper|epyc|xeon|embedded|snapdragon|dimensity|tensor)\b/g, ' ')
      .replace(/[^a-z0-9]+/g, ' ').trim();
    var compact = cleaned.replace(/\s+/g, '');
    return Array.from(new Set([compact].concat(cleaned.split(/\s+/).filter(function (t) { return t.length >= 2; })))).filter(Boolean);
  }
  function highlight(text, rawQuery) {
    var html = escapeHtml(text);
    var q = String(rawQuery || '').trim();
    if (!q) return html;
    var tokens = q.split(/\s+/).filter(function (t) { return t.length >= 2; })
      .map(function (t) { return t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); });
    if (!tokens.length) return html;
    try {
      return html.replace(new RegExp('(' + tokens.join('|') + ')', 'gi'), '<mark>$1</mark>');
    } catch (e) { return html; }
  }
  function currentBench() {
    var list = state.data.benchmarks;
    for (var i = 0; i < list.length; i++) {
      if (list[i].key === state.benchKey) return list[i];
    }
    return list[0];
  }
  function cpuById(id) {
    return state.data.cpus.filter(function (c) { return c.id === id; })[0] || null;
  }
  function toast(msg) {
    el.toast.textContent = msg;
    el.toast.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { el.toast.hidden = true; }, 2200);
  }
  function download(filename, content, mime) {
    var blob = new Blob([content], { type: mime || 'text/plain;charset=utf-8' });
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url; a.download = filename;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
  }

  // ---------------------------------------------------------------- 数据存取
  /** 合并 scripts/fetch-passmark.mjs 抓取的 PassMark 真实公开榜与核实快照 */
  function mergePassmark(base) {
    var pm = global.PASSMARK_DATA;
    if (!pm || !Array.isArray(pm.cpus) || !pm.cpus.length) return base;
    var byName = {};
    var cpus = base.cpus.slice();
    cpus.forEach(function (c) { byName[normalize(c.name)] = c; });
    pm.cpus.forEach(function (r) {
      var name = r[1], key = normalize(name), existing = byName[key];
      if (existing) {
        if (r[5] != null) existing.scores.passmarkMark = r[5];
        if (r[6] != null) existing.scores.passmarkSingle = r[6];
        if (r[3] != null && !existing.cores) existing.cores = r[3];
        if (r[4] != null && !existing.threads) existing.threads = r[4];
        return;
      }
      var scores = {};
      if (r[5] != null) scores.passmarkMark = r[5];
      if (r[6] != null) scores.passmarkSingle = r[6];
      var item = {
        id: r[0], name: name, brand: r[2], cores: r[3], threads: r[4],
        scores: scores, aliases: makeAliases(name)
      };
      byName[key] = item;
      cpus.push(item);
    });
    return {
      datasetVersion: base.datasetVersion + ' + PassMark ' + pm.fetchedAt + ' 抓取',
      sourceNote: base.sourceNote + ' 另含 PassMark CPU Benchmarks 官方公开榜真实抓取（' + pm.fetchedAt + '）：'
        + pm.cpus.length + ' 款 CPU Mark，Top ' + (pm.cpus.filter(function (r) { return r[6] != null; }).length)
        + ' 款单线程分；PassMark 数据版权归 Passmark Software，仅作个人本地参考。',
      benchmarks: base.benchmarks.concat(pm.benchmarks),
      cpus: cpus
    };
  }
  function loadData() {
    try {
      var raw = localStorage.getItem(STORE_KEY);
      if (raw) {
        var parsed = JSON.parse(raw);
        if (parsed && Array.isArray(parsed.cpus) && parsed.cpus.length) {
          parsed.benchmarks = global.CPU_BENCH_DATA.benchmarks;
          parsed.datasetVersion = parsed.datasetVersion || '自定义';
          return parsed;
        }
      }
    } catch (e) { /* 忽略损坏的本地缓存 */ }
    return BUILTIN;
  }
  function saveCustomData(data) {
    state.data = data;
    try { localStorage.setItem(STORE_KEY, JSON.stringify(data)); } catch (e) { /* 存储不可用时仅内存生效 */ }
  }

  // ---------------------------------------------------------------- 排名与筛选
  function rankedForBench(key) {
    var list = state.data.cpus.filter(function (c) {
      return typeof c.scores[key] === 'number' && isFinite(c.scores[key]);
    });
    list.sort(function (a, b) { return b.scores[key] - a.scores[key]; });
    var rank = 0, prev = null;
    list.forEach(function (c, i) {
      if (prev === null || c.scores[key] < prev) { rank = i + 1; prev = c.scores[key]; }
      c._rank = rank;
    });
    return list;
  }
  function matchesQuery(cpu, query) {
    if (!query) return true;
    var tokens = query.toLowerCase().split(/\s+/).filter(Boolean);
    var hay = [cpu.name, cpu.brand, cpu.series || '', String(cpu.year || '')]
      .concat(cpu.aliases || makeAliases(cpu.name)).map(normalize).join(' ');
    var compactQuery = normalize(query);
    if (compactQuery && hay.indexOf(compactQuery) !== -1) return true;
    return tokens.every(function (t) { return hay.indexOf(normalize(t)) !== -1; });
  }
  function visibleRows() {
    var ranked = rankedForBench(state.benchKey);
    var rows = ranked.filter(function (c) { return matchesQuery(c, state.query); });
    var field = state.sortField === 'name' ? 'name' : 'score';
    var dir = state.sortDir;
    rows.sort(function (a, b) {
      var av = field === 'name' ? a.name.toLowerCase() : a.scores[state.benchKey];
      var bv = field === 'name' ? b.name.toLowerCase() : b.scores[state.benchKey];
      if (av === bv) return (a._rank || 0) - (b._rank || 0);
      return av < bv ? (dir === 'asc' ? -1 : 1) : (dir === 'asc' ? 1 : -1);
    });
    return { rows: rows, totalInBench: ranked.length, maxScore: ranked.length ? ranked[0].scores[state.benchKey] : 0 };
  }

  // ---------------------------------------------------------------- 渲染
  function renderTabs() {
    var html = state.data.benchmarks.map(function (b) {
      var active = b.key === state.benchKey;
      return '<button class="tab' + (active ? ' is-active' : '') + '" type="button" role="tab" ' +
        'aria-selected="' + active + '" data-bench="' + b.key + '">' + escapeHtml(b.label) + '</button>';
    }).join('');
    el.tabs.innerHTML = html;
  }
  function renderSortHeaders() {
    var defs = [
      { el: el.sortRank, field: 'rank', asc: 'asc' },
      { el: el.sortName, field: 'name', asc: 'asc' },
      { el: el.sortScore, field: 'score', asc: 'desc' }
    ];
    defs.forEach(function (d) {
      var active = state.sortField === d.field;
      d.el.classList.toggle('is-sorted', active);
      d.el.querySelector('.sort-arrow').textContent = active ? (state.sortDir === 'asc' ? '▲' : '▼') : '↕';
      d.el.setAttribute('aria-sort', active ? (state.sortDir === 'asc' ? 'ascending' : 'descending') : 'none');
    });
  }
  function renderTable() {
    var info = visibleRows();
    var benchKey = state.benchKey;
    var max = info.maxScore || 1;
    var bench = currentBench();
    el.benchNote.textContent = bench.note;
    if (state.data === global.CPU_BENCH_SNAPSHOT) {
      el.benchSource.textContent = '来源：用户参考截图';
      el.benchSource.removeAttribute('href');
    } else {
      el.benchSource.textContent = bench.sourceName + ' ↗';
      el.benchSource.href = bench.sourceUrl;
    }
    el.resultCount.textContent = '共 ' + info.totalInBench + ' 款 · 显示 ' + info.rows.length + ' 款';
    el.emptyState.hidden = info.rows.length > 0;

    var html = info.rows.map(function (c) {
      var score = c.scores[benchKey];
      var pct = Math.max(1, Math.min(100, (score / max) * 100));
      var selected = state.selected.indexOf(c.id) !== -1;
      var rankClass = c._rank <= 3 ? ' rank-' + c._rank : '';
      var spec = [c.cores ? c.cores + ' 核' : '', c.threads ? c.threads + ' 线程' : '']
        .filter(Boolean).join(' / ');
      return '<tr class="' + (selected ? 'is-selected' : '') + '" data-id="' + escapeHtml(c.id) + '">' +
        '<td><input type="checkbox" class="row-check" ' + (selected ? 'checked' : '') +
          ' aria-label="选择 ' + escapeHtml(c.name) + '" data-id="' + escapeHtml(c.id) + '"></td>' +
        '<td><span class="rank-num' + rankClass + '">' + c._rank + '</span></td>' +
        '<td><div class="cpu-cell"><span class="brand-dot" data-brand="' + escapeHtml(c.brand || '') + '"></span>' +
          '<div class="cpu-main"><div class="cpu-name" title="' + escapeHtml(c.name) + '">' + highlight(c.name, state.query) + '</div>' +
          (spec ? '<div class="cpu-spec">' + escapeHtml(spec) + '</div>' : '') + '</div></div></td>' +
        '<td><div class="score-cell"><div class="bar-track"><div class="bar-fill" style="width:' + pct.toFixed(2) + '%"></div></div>' +
          '<span class="score-value">' + formatNumber(score) + '</span></div></td>' +
        '</tr>';
    }).join('');
    el.rankBody.innerHTML = html;

    var checked = info.rows.filter(function (c) { return state.selected.indexOf(c.id) !== -1; }).length;
    el.checkAll.checked = info.rows.length > 0 && checked === info.rows.length;
    el.checkAll.indeterminate = checked > 0 && checked < info.rows.length;
  }
  function renderCompareBar() {
    var n = state.selected.length;
    el.compareBar.hidden = n === 0;
    el.selectedCount.textContent = n;
    el.btnCompare.disabled = n < 2;
    el.btnCompare.textContent = n < 2 ? '再选 ' + (2 - n) + ' 款' : '对比 ' + n + ' 款';
    var histCount = loadHistory().length;
    el.btnHistory.textContent = histCount ? '历史对比 (' + histCount + ')' : '历史对比';
    el.selectedChips.innerHTML = state.selected.map(function (id) {
      var c = cpuById(id);
      return c ? '<span class="chip">' + escapeHtml(c.name) + ' <button type="button" data-remove="' + escapeHtml(id) + '" aria-label="移除 ' + escapeHtml(c.name) + '">×</button></span>' : '';
    }).join('');
  }
  function syncMeta() {
    el.datasetMeta.textContent = (state.data === global.CPU_BENCH_SNAPSHOT ? '参考截图快照' : '公开榜核实数据') +
      ' · ' + state.data.cpus.length + ' 款 CPU · ' + state.data.datasetVersion;
    el.sourceNote.textContent = state.data.sourceNote;
  }
  function renderAll() {
    syncMeta();
    renderTabs();
    renderSortHeaders();
    renderTable();
    renderCompareBar();
  }

  // ---------------------------------------------------------------- 对比面板
  function compositeScores(cpus) {
    var maxByBench = {};
    state.data.benchmarks.forEach(function (b) {
      var vals = state.data.cpus.map(function (c) { return c.scores[b.key]; })
        .filter(function (v) { return typeof v === 'number'; });
      maxByBench[b.key] = vals.length ? Math.max.apply(null, vals) : 0;
    });
    return cpus.map(function (c) {
      var sum = 0, count = 0;
      state.data.benchmarks.forEach(function (b) {
        var v = c.scores[b.key];
        if (typeof v === 'number' && maxByBench[b.key]) { sum += (v / maxByBench[b.key]) * 100; count += 1; }
      });
      return { cpu: c, index: count ? sum / count : 0 };
    });
  }
  function benchMax(key) {
    var vals = state.data.cpus.map(function (c) { return c.scores[key]; })
      .filter(function (v) { return typeof v === 'number'; });
    return vals.length ? Math.max.apply(null, vals) : 0;
  }
  function relativeLabel(c, baseline, key) {
    if (c.id === baseline.id) return { text: '基准', up: false };
    var cv = c.scores[key], bv = baseline.scores[key];
    if (typeof cv !== 'number' || typeof bv !== 'number' || bv <= 0) return { text: '', up: false };
    var diff = (cv / bv - 1) * 100;
    return {
      text: (diff >= 0 ? '+' : '') + diff.toFixed(1) + '% · ' + (cv / bv).toFixed(2) + '×',
      up: diff > 0
    };
  }
  /** 条形对比：每个榜单一个区块，CPU 为纵轴，长条从同一起点横向展开 */
  function renderCompareBars(cpus, baseline) {
    return state.data.benchmarks.map(function (b) {
      var max = benchMax(b.key);
      var sorted = cpus.slice().sort(function (a, b2) {
        var av = a.scores[b.key], bv = b2.scores[b.key];
        if (typeof av !== 'number' && typeof bv !== 'number') return 0;
        if (typeof av !== 'number') return 1;
        if (typeof bv !== 'number') return -1;
        return bv - av;
      });
      var rows = sorted.map(function (c) {
        var v = c.scores[b.key];
        var lead = max > 0 && v === max;
        var rel = relativeLabel(c, baseline, b.key);
        var cls = 'bar-row' + (c.id === baseline.id ? ' is-baseline' : '') + (lead ? ' is-lead' : '') + (typeof v !== 'number' ? ' is-empty' : '');
        return '<div class="' + cls + '">' +
          '<span class="bar-name" title="' + escapeHtml(c.name) + '">' + (lead ? '★ ' : '') + escapeHtml(c.name) + '</span>' +
          '<div class="bar-track-lg">' + (typeof v === 'number'
            ? '<div class="bar-fill-lg" data-brand="' + escapeHtml(c.brand || '') + '" style="width:' + ((v / (max || 1)) * 100).toFixed(2) + '%"></div>' : '') + '</div>' +
          '<span class="bar-val">' + (typeof v === 'number' ? formatNumber(v) : '—') + '</span>' +
          '<span class="bar-rel' + (rel.up ? ' up' : '') + '">' + rel.text + '</span>' +
          '</div>';
      }).join('');
      return '<section class="bar-section">' +
        '<div class="bar-section-head"><h3>' + escapeHtml(b.label) + '</h3>' +
        (b.sourceUrl ? '<a class="source-link" href="' + escapeHtml(b.sourceUrl) + '" target="_blank" rel="noopener noreferrer">' + escapeHtml(b.sourceName) + ' ↗</a>' : '') +
        '</div>' + rows + '</section>';
    }).join('');
  }
  /** 分数矩阵：行=榜单，列=CPU（保留原紧凑视图） */
  function renderCompareMatrix(cpus, baseline) {
    var head = '<thead><tr><th>榜单</th>' + cpus.map(function (c) {
      return '<th class="' + (c.id === baseline.id ? 'is-baseline' : '') + '">' + escapeHtml(c.name) +
        (c.id === baseline.id ? ' <small>(基准)</small>' : '') + '</th>';
    }).join('') + '</tr></thead>';

    var body = '<tbody>' + state.data.benchmarks.map(function (b) {
      var max = benchMax(b.key);
      var cells = cpus.map(function (c) {
        var v = c.scores[b.key];
        if (typeof v !== 'number') return '<td><span class="no-score">—</span></td>';
        var rel = relativeLabel(c, baseline, b.key);
        var relClass = 'cell-rel' + (rel.up ? ' up' : '') + (v === max ? ' lead' : '');
        return '<td><span class="cell-score">' + formatNumber(v) + '</span>' +
          '<span class="' + relClass + '">' + rel.text + '</span>' +
          '<div class="matrix-bar"><i style="width:' + ((v / (max || 1)) * 100).toFixed(1) + '%"></i></div></td>';
      }).join('');
      return '<tr><td>' + escapeHtml(b.label) + '</td>' + cells + '</tr>';
    }).join('') + '</tbody>';
    return '<table class="matrix">' + head + body + '</table>';
  }
  function renderCompare() {
    var cpus = state.selected.map(cpuById).filter(Boolean);
    if (cpus.length < 2) return;
    if (!cpus.some(function (c) { return c.id === state.baselineId; })) state.baselineId = cpus[0].id;
    var baseline = cpuById(state.baselineId) || cpus[0];

    el.baselineSelect.innerHTML = cpus.map(function (c) {
      return '<option value="' + escapeHtml(c.id) + '"' + (c.id === baseline.id ? ' selected' : '') + '>' + escapeHtml(c.name) + '</option>';
    }).join('');
    Array.prototype.forEach.call(document.querySelectorAll('#compareModal [data-view]'), function (btn) {
      btn.classList.toggle('is-active', btn.getAttribute('data-view') === state.compareView);
    });

    var composites = compositeScores(cpus).sort(function (a, b) { return b.index - a.index; });
    var winnerId = composites[0].cpu.id;
    var summary = '<div class="compare-summary">' + composites.map(function (item) {
      return '<div class="summary-card' + (item.cpu.id === winnerId ? ' is-winner' : '') + '">' +
        '<div class="summary-name" title="' + escapeHtml(item.cpu.name) + '">' + (item.cpu.id === winnerId ? '★ ' : '') + escapeHtml(item.cpu.name) + '</div>' +
        '<div class="summary-score">' + item.index.toFixed(1) + '<small>综合指数</small></div></div>';
    }).join('') + '</div>';

    var chart = state.compareView === 'matrix'
      ? renderCompareMatrix(cpus, baseline)
      : renderCompareBars(cpus, baseline);
    var note = '<p class="hint" style="margin:-6px 0 12px">条形长度以该榜全榜最高分为 100%；★ 标记单项领先者。' +
      '综合指数 = 各榜相对全榜最高分的百分比均值；百分比表示相对所选基准的差距。</p>';
    el.compareContent.innerHTML = summary + note + chart;
  }

  // ---------------------------------------------------------------- 历史对比
  function loadHistory() {
    try {
      var raw = localStorage.getItem(HISTORY_KEY);
      var list = raw ? JSON.parse(raw) : [];
      return Array.isArray(list)
        ? list.filter(function (x) { return x && Array.isArray(x.ids) && x.ids.length >= 2; })
        : [];
    } catch (e) { return []; }
  }
  function saveHistory(list) {
    try { localStorage.setItem(HISTORY_KEY, JSON.stringify(list.slice(0, MAX_HISTORY))); } catch (e) { /* noop */ }
  }
  function shortCpuName(name) {
    var s = String(name || '').trim();
    var prefix = /^(Intel|AMD|Apple|Qualcomm|MediaTek|Samsung|HiSilicon|ARM|Sapphire|Hygon|Ampere|Core|Ultra|Ryzen|Threadripper|EPYC|Xeon|Snapdragon|Dimensity|Exynos|Kirin|PRO|Embedded|Processor|CPU)\s+/i;
    var prev;
    do { prev = s; s = s.replace(prefix, ''); } while (s !== prev);
    s = s.replace(/\s+(?:@.*|CPU|Processor)$/i, '').trim();
    return s || name;
  }
  function defaultCompareName(cpus) {
    var names = cpus.slice(0, 3).map(function (c) { return shortCpuName(c.name); });
    return names.join(' vs ') + (cpus.length > 3 ? ' 等 ' + cpus.length + ' 款' : '');
  }
  function saveCurrentCompare() {
    var cpus = state.selected.map(cpuById).filter(Boolean);
    if (cpus.length < 2) { toast('请先选择至少 2 款 CPU'); return; }
    var list = loadHistory();
    var ids = cpus.map(function (c) { return c.id; });
    if (list.some(function (h) { return h.ids.join('|') === ids.join('|'); })) {
      toast('该对比组合已保存在历史中');
      return;
    }
    var name = defaultCompareName(cpus);
    var baseline = cpus.some(function (c) { return c.id === state.baselineId; }) ? state.baselineId : cpus[0].id;
    list.unshift({
      id: 'h-' + Date.now() + '-' + Math.random().toString(36).slice(2, 6),
      name: name,
      ids: ids,
      baselineId: baseline,
      view: state.compareView,
      createdAt: new Date().toLocaleString('zh-CN', { hour12: false })
    });
    saveHistory(list);
    renderCompareBar();
    toast('已保存对比：' + name);
  }
  function renderHistory() {
    var list = loadHistory();
    el.btnClearHistory.disabled = list.length === 0;
    if (!list.length) {
      el.historyContent.innerHTML = '<div class="history-empty"><div class="empty-icon">🕘</div>' +
        '<p>还没有保存的对比</p><p class="hint">在对比面板点击「保存对比」，即可把当前 CPU 组合存到这里。</p></div>';
      return;
    }
    el.historyContent.innerHTML = '<div class="history-list">' + list.map(function (h) {
      var names = h.ids.map(function (id) { var c = cpuById(id); return c ? c.name : '（已移除）' + id; });
      var available = names.filter(function (n) { return n.indexOf('（已移除）') !== 0; }).length;
      return '<div class="history-item">' +
        '<div class="history-item-head"><span class="history-name" title="' + escapeHtml(h.name) + '">' + escapeHtml(h.name) + '</span>' +
        '<span class="history-meta">' + escapeHtml(h.createdAt || '') + ' · ' + h.ids.length + ' 款</span></div>' +
        '<div class="history-cpus">' + escapeHtml(names.join('  /  ')) + '</div>' +
        '<div class="history-actions">' +
          '<button class="btn btn-primary" type="button" data-history-load="' + escapeHtml(h.id) + '" ' + (available < 2 ? 'disabled' : '') + '>载入对比</button>' +
          '<button class="btn" type="button" data-history-delete="' + escapeHtml(h.id) + '">删除</button>' +
        '</div></div>';
    }).join('') + '</div>';
  }
  function openHistory() { renderHistory(); openModal('historyModal'); }
  function loadHistoryItem(id) {
    var list = loadHistory();
    var h = list.filter(function (x) { return x.id === id; })[0];
    if (!h) return;
    var valid = h.ids.filter(function (cid) { return !!cpuById(cid); });
    if (valid.length < 2) { toast('该历史中的 CPU 已不在当前数据集中'); return; }
    state.selected = valid.slice(0, MAX_COMPARE);
    state.baselineId = h.baselineId && valid.indexOf(h.baselineId) !== -1 ? h.baselineId : valid[0];
    state.compareView = h.view === 'matrix' ? 'matrix' : 'bars';
    closeModal('historyModal');
    renderTable();
    renderCompareBar();
    openModal('compareModal');
    toast('已载入历史对比：' + h.name);
  }
  function deleteHistoryItem(id) {
    saveHistory(loadHistory().filter(function (x) { return x.id !== id; }));
    renderHistory();
    renderCompareBar();
    toast('已删除该历史对比');
  }
  function clearHistory() {
    if (!loadHistory().length) return;
    saveHistory([]);
    renderHistory();
    renderCompareBar();
    toast('已清空历史对比');
  }
  function openModal(id) {
    $(id).hidden = false;
    if (id === 'compareModal') renderCompare();
  }
  function closeModal(id) { $(id).hidden = true; }
  function closeTopModal() {
    var ids = ['dataModal', 'testModal', 'historyModal', 'compareModal'];
    for (var i = 0; i < ids.length; i++) {
      if (!$(ids[i]).hidden) { closeModal(ids[i]); return true; }
    }
    return false;
  }

  // ---------------------------------------------------------------- 本机速测
  var WORKER_CODE = [
    'self.onmessage = function (e) {',
    '  var ms = e.data.ms, x = 1.000001, t = performance.now(), iter = 0;',
    '  while (performance.now() - t < ms) {',
    '    for (var i = 0; i < 200000; i++) { x = x * 1.0000001 + 0.0000001; }',
    '    iter++;',
    '  }',
    '  self.postMessage({ ops: iter * 200000, ms: performance.now() - t });',
    '};'
  ].join('\n');

  function runSingleCore(ms) {
    return new Promise(function (resolve) {
      var x = 1.000001, t = performance.now(), iter = 0;
      while (performance.now() - t < ms) {
        for (var i = 0; i < 200000; i++) { x = x * 1.0000001 + 0.0000001; }
        iter++;
      }
      resolve({ ops: iter * 200000, ms: performance.now() - t, sink: x });
    });
  }
  function fallbackMultiCore(ms, threads, resolve) {
    var chain = Promise.resolve([]);
    for (var i = 0; i < threads; i++) {
      chain = chain.then(function (acc) {
        return runSingleCore(ms).then(function (r) { acc.push(r); return acc; });
      });
    }
    chain.then(function (results) {
      var total = results.reduce(function (s, r) { return s + r.ops; }, 0);
      var avgMs = results.reduce(function (s, r) { return s + r.ms; }, 0) / results.length;
      resolve({ ops: total, ms: avgMs, threads: threads, degraded: true });
    });
  }
  function runMultiCore(ms, threads) {
    return new Promise(function (resolve) {
      var blobUrl = null;
      try { blobUrl = URL.createObjectURL(new Blob([WORKER_CODE], { type: 'application/javascript' })); } catch (e) { /* noop */ }
      if (!blobUrl) return fallbackMultiCore(ms, threads, resolve);
      var workers = [], done = 0, totalOps = 0, maxMs = 0;
      function finish() {
        workers.forEach(function (w) { try { w.terminate(); } catch (e) { /* noop */ } });
        URL.revokeObjectURL(blobUrl);
        if (totalOps === 0) return fallbackMultiCore(ms, threads, resolve);
        resolve({ ops: totalOps, ms: maxMs / (threads || 1), threads: threads });
      }
      for (var i = 0; i < threads; i++) {
        var w;
        try { w = new Worker(blobUrl); }
        catch (err) { return fallbackMultiCore(ms, threads, resolve); }
        workers.push(w);
        w.onmessage = function (e) {
          totalOps += e.data.ops;
          maxMs = Math.max(maxMs, e.data.ms);
          if (++done === threads) finish();
        };
        w.onerror = function () {
          if (++done === threads) finish();
        };
        w.postMessage({ ms: ms });
      }
    });
  }
  function runQuickTest() {
    var cores = Math.max(1, Math.min(8, global.navigator && global.navigator.hardwareConcurrency || 4));
    el.testContent.innerHTML = '<div class="progress"><span class="spinner"></span>正在运行单核与 ' + cores + ' 线程并发测试…</div>';
    el.btnRunTest.disabled = true;
    setTimeout(function () {
      runSingleCore(700).then(function (single) {
        return runMultiCore(700, cores).then(function (multi) {
          var sMops = single.ops / single.ms / 1000;
          var mMops = multi.ops / (multi.ms * cores) / 1000;
          var speedup = sMops > 0 ? multi.ops / multi.ms / (single.ops / single.ms) : 0;
          var bench = currentBench();
          var candidates = state.data.cpus
            .filter(function (c) { return typeof c.scores[bench.key] === 'number' && c.cores; })
            .map(function (c) { return { cpu: c, delta: Math.abs(c.cores - cores) + Math.abs((c.threads || c.cores) - cores) * 0.25 }; })
            .sort(function (a, b) { return a.delta - b.delta; })
            .slice(0, 3).map(function (x) { return x.cpu; });

          el.testContent.innerHTML =
            '<div class="test-grid">' +
              '<div class="test-stat"><div class="test-stat-label">单核吞吐</div><div class="test-stat-value">' + sMops.toFixed(1) + '<small>M ops/s</small></div></div>' +
              '<div class="test-stat"><div class="test-stat-label">' + cores + ' 线程并发吞吐</div><div class="test-stat-value">' + (mMops * cores).toFixed(1) + '<small>M ops/s</small></div></div>' +
              '<div class="test-stat"><div class="test-stat-label">并发加速比</div><div class="test-stat-value">' + speedup.toFixed(2) + '<small>×</small></div></div>' +
            '</div>' +
            '<p class="hint">浏览器 JS 微基准仅反映当前 WebView 的整数/浮点运算吞吐，<strong>不与 Geekbench / Cinebench 分数做等值换算</strong>。' +
            '逻辑核心数来自 <code>navigator.hardwareConcurrency</code>（' + cores + '），实际物理核心可能不同。' +
            (multi.degraded ? '当前环境不支持 Web Worker，已降级为主线程顺序测试。' : '') + '</p>' +
            '<div class="data-section"><h3>规格相近的榜单型号（' + escapeHtml(bench.short) + '）</h3>' +
            '<div class="data-actions">' + candidates.map(function (c) {
              return '<button class="btn" type="button" data-pick="' + escapeHtml(c.id) + '">' + escapeHtml(c.name) +
                ' · ' + formatNumber(c.scores[bench.key]) + '</button>';
            }).join('') + '</div>' +
            '<p class="hint" style="margin-top:8px">点击型号可勾选并加入横向对比。</p></div>';
          el.btnRunTest.disabled = false;
        });
      }).catch(function (err) {
        el.testContent.innerHTML = '<p class="hint" style="color:var(--amd)">速测失败：' + escapeHtml(err.message || String(err)) + '</p>';
        el.btnRunTest.disabled = false;
      });
    }, 30);
  }

  // ---------------------------------------------------------------- 导入导出
  function exportCsv(filename, headers, rows) {
    var lines = [headers].concat(rows).map(function (row) {
      return row.map(function (v) {
        var s = v == null ? '' : String(v);
        return /[",\r\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
      }).join(',');
    });
    download(filename, '\ufeff' + lines.join('\r\n'), 'text/csv;charset=utf-8');
  }
  function exportCurrentCsv() {
    var bench = currentBench();
    var ranked = rankedForBench(bench.key);
    exportCsv('cpu-rank-' + bench.key + '.csv',
      ['排名', '型号', '品牌', '核心', '线程', bench.label + '（' + bench.sourceName + '）'],
      ranked.map(function (c) {
        return [c._rank, c.name, c.brand, c.cores, c.threads, c.scores[bench.key]];
      }));
    toast('已导出当前榜 CSV');
  }
  function exportCompareCsv() {
    var cpus = state.selected.map(cpuById).filter(Boolean);
    if (cpus.length < 2) return;
    var headers = ['榜单'].concat(cpus.map(function (c) { return c.name; }));
    var rows = state.data.benchmarks.map(function (b) {
      return [b.label].concat(cpus.map(function (c) { return c.scores[b.key] == null ? '' : c.scores[b.key]; }));
    });
    var comp = compositeScores(cpus);
    rows.push(['综合指数'].concat(comp.map(function (x) { return x.index.toFixed(1); })));
    exportCsv('cpu-compare.csv', headers, rows);
    toast('已导出对比 CSV');
  }
  function exportAllJson() {
    download('cpu-bench-data.json', JSON.stringify(state.data, null, 2), 'application/json;charset=utf-8');
    toast('已导出全部数据 JSON');
  }
  function normalizeImported(raw) {
    var list = Array.isArray(raw) ? raw : (raw && Array.isArray(raw.cpus) ? raw.cpus : null);
    if (!list || !list.length) throw new Error('JSON 需为 CPU 数组，或包含 cpus 数组的对象');
    var fields = state.data.benchmarks.map(function (b) { return b.key; });
    var cpus = list.map(function (item, i) {
      if (!item || typeof item.name !== 'string' || !item.name.trim()) throw new Error('第 ' + (i + 1) + ' 条缺少 name');
      var scores = {};
      fields.forEach(function (k) {
        var v = item.scores && item.scores[k];
        if (typeof v === 'number' && isFinite(v) && v > 0) scores[k] = v;
      });
      if (!Object.keys(scores).length) throw new Error('第 ' + (i + 1) + ' 条没有任何有效 scores');
      return {
        id: String(item.id || 'custom-' + normalize(item.name) + '-' + i),
        name: item.name.trim(),
        brand: String(item.brand || 'Custom'),
        series: String(item.series || ''),
        cores: typeof item.cores === 'number' ? item.cores : null,
        threads: typeof item.threads === 'number' ? item.threads : null,
        year: typeof item.year === 'number' ? item.year : null,
        scores: scores,
        aliases: Array.isArray(item.aliases) ? item.aliases : makeAliases(item.name)
      };
    });
    return {
      datasetVersion: (raw && raw.datasetVersion) || '自定义导入',
      sourceNote: (raw && raw.sourceNote) || '用户导入的自定义榜单数据（仅保存在本机浏览器/宿主存储中）。',
      benchmarks: BUILTIN.benchmarks,
      cpus: cpus
    };
  }
  function importFromText(text) {
    try {
      var data = normalizeImported(JSON.parse(text));
      saveCustomData(data);
      state.selected = [];
      state.baselineId = null;
      renderAll();
      el.importResult.classList.remove('is-error');
      el.importResult.textContent = '导入成功：' + data.cpus.length + ' 款 CPU。';
      toast('已导入 ' + data.cpus.length + ' 款 CPU');
    } catch (err) {
      el.importResult.classList.add('is-error');
      el.importResult.textContent = '导入失败：' + (err.message || String(err));
    }
  }
  function restoreBuiltin() {
    try { localStorage.removeItem(STORE_KEY); } catch (e) { /* noop */ }
    state.data = BUILTIN;
    state.selected = [];
    state.baselineId = null;
    renderAll();
    el.importResult.classList.remove('is-error');
    el.importResult.textContent = '已恢复公开榜核实数据（' + BUILTIN.cpus.length + ' 款 CPU）。';
    toast('已恢复核实数据');
  }
  function loadSnapshot() {
    var snap = global.CPU_BENCH_SNAPSHOT;
    if (!snap) { toast('未找到参考截图快照'); return; }
    try { localStorage.removeItem(STORE_KEY); } catch (e) { /* noop */ }
    state.data = snap;
    state.benchKey = 'gb6Multi';
    state.query = '';
    el.search.value = '';
    el.btnClearSearch.hidden = true;
    state.selected = [];
    state.baselineId = null;
    renderAll();
    el.importResult.classList.remove('is-error');
    el.importResult.textContent = '已载入参考截图快照（9 条，仅 Geekbench 6 多核；口径未公开）。';
    toast('已载入参考截图快照');
  }

  // ---------------------------------------------------------------- 事件绑定
  function bindEvents() {
    el.tabs.addEventListener('click', function (e) {
      var btn = e.target.closest('[data-bench]');
      if (!btn) return;
      state.benchKey = btn.getAttribute('data-bench');
      renderAll();
    });

    el.search.addEventListener('input', function () {
      state.query = el.search.value.trim();
      el.btnClearSearch.hidden = !state.query;
      renderTable();
    });
    el.btnClearSearch.addEventListener('click', function () {
      el.search.value = ''; state.query = ''; el.btnClearSearch.hidden = true; renderTable(); el.search.focus();
    });
    el.btnResetSearch.addEventListener('click', function () {
      el.search.value = ''; state.query = ''; el.btnClearSearch.hidden = true; renderTable();
    });

    function toggleSort(field, defaultDir) {
      if (state.sortField === field) state.sortDir = state.sortDir === 'asc' ? 'desc' : 'asc';
      else { state.sortField = field; state.sortDir = defaultDir; }
      renderSortHeaders();
      renderTable();
    }
    el.sortRank.addEventListener('click', function () { toggleSort('rank', 'asc'); });
    el.sortName.addEventListener('click', function () { toggleSort('name', 'asc'); });
    el.sortScore.addEventListener('click', function () { toggleSort('score', 'desc'); });

    el.checkAll.addEventListener('change', function () {
      var rows = visibleRows().rows;
      var ids = rows.map(function (c) { return c.id; });
      if (el.checkAll.checked) {
        ids.forEach(function (id) { if (state.selected.indexOf(id) === -1 && state.selected.length < MAX_COMPARE) state.selected.push(id); });
        if (ids.length > MAX_COMPARE) toast('最多同时对比 ' + MAX_COMPARE + ' 款 CPU');
      } else {
        state.selected = state.selected.filter(function (id) { return ids.indexOf(id) === -1; });
      }
      renderTable(); renderCompareBar();
    });

    el.rankBody.addEventListener('change', function (e) {
      var cb = e.target.closest('.row-check');
      if (!cb) return;
      var id = cb.getAttribute('data-id');
      if (cb.checked) {
        if (state.selected.length >= MAX_COMPARE) {
          cb.checked = false;
          toast('最多同时对比 ' + MAX_COMPARE + ' 款 CPU');
          return;
        }
        if (state.selected.indexOf(id) === -1) state.selected.push(id);
      } else {
        state.selected = state.selected.filter(function (x) { return x !== id; });
      }
      renderTable(); renderCompareBar();
    });

    el.selectedChips.addEventListener('click', function (e) {
      var btn = e.target.closest('[data-remove]');
      if (!btn) return;
      var id = btn.getAttribute('data-remove');
      state.selected = state.selected.filter(function (x) { return x !== id; });
      renderTable(); renderCompareBar();
    });
    el.btnClearSelection.addEventListener('click', function () {
      state.selected = []; state.baselineId = null; renderTable(); renderCompareBar();
    });
    el.btnCompare.addEventListener('click', function () { openModal('compareModal'); });
    el.btnHistory.addEventListener('click', openHistory);
    el.btnHistoryInCompare.addEventListener('click', openHistory);
    el.btnSaveCompare.addEventListener('click', saveCurrentCompare);
    el.btnClearHistory.addEventListener('click', clearHistory);
    el.baselineSelect.addEventListener('change', function () {
      state.baselineId = el.baselineSelect.value;
      renderCompare();
    });
    el.btnExportCompare.addEventListener('click', exportCompareCsv);

    document.addEventListener('click', function (e) {
      var viewBtn = e.target.closest('#compareModal [data-view]');
      if (viewBtn) {
        state.compareView = viewBtn.getAttribute('data-view');
        renderCompare();
        return;
      }
      var loadBtn = e.target.closest('[data-history-load]');
      if (loadBtn) { loadHistoryItem(loadBtn.getAttribute('data-history-load')); return; }
      var delBtn = e.target.closest('[data-history-delete]');
      if (delBtn) { deleteHistoryItem(delBtn.getAttribute('data-history-delete')); return; }
      var close = e.target.closest('[data-close]');
      if (close) { closeModal(close.getAttribute('data-close')); return; }
      var pick = e.target.closest('[data-pick]');
      if (pick) {
        var id = pick.getAttribute('data-pick');
        if (state.selected.indexOf(id) === -1) {
          if (state.selected.length >= MAX_COMPARE) { toast('最多同时对比 ' + MAX_COMPARE + ' 款 CPU'); return; }
          state.selected.push(id);
        }
        renderTable(); renderCompareBar();
        toast('已加入对比：' + (cpuById(id) || {}).name);
      }
    });

    el.btnQuickTest.addEventListener('click', function () {
      openModal('testModal');
      runQuickTest();
    });
    el.btnRunTest.addEventListener('click', runQuickTest);
    el.btnData.addEventListener('click', function () { openModal('dataModal'); });
    el.btnExportCsv.addEventListener('click', exportCurrentCsv);
    el.btnExportJson.addEventListener('click', exportAllJson);
    el.btnRestore.addEventListener('click', restoreBuiltin);
    el.btnLoadSnapshot.addEventListener('click', loadSnapshot);
    el.btnImport.addEventListener('click', function () { importFromText(el.importText.value); });
    el.importFile.addEventListener('change', function () {
      var file = el.importFile.files && el.importFile.files[0];
      if (!file) return;
      var reader = new FileReader();
      reader.onload = function () { el.importText.value = String(reader.result || ''); importFromText(el.importText.value); };
      reader.readAsText(file, 'utf-8');
      el.importFile.value = '';
    });

    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') {
        if (!closeTopModal()) {
          el.search.value = ''; state.query = ''; el.btnClearSearch.hidden = true; renderTable();
        }
        return;
      }
      var tag = (e.target && e.target.tagName || '').toLowerCase();
      var typing = tag === 'input' || tag === 'textarea' || tag === 'select';
      if ((e.key === '/' && !typing) || ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k')) {
        e.preventDefault(); el.search.focus(); el.search.select();
      }
    });
  }

  // ---------------------------------------------------------------- 宿主探测
  function detectHost() {
    var host = global.otools || global.utools;
    var hasTauri = !!(global.__TAURI_INTERNALS__ && typeof global.__TAURI_INTERNALS__.invoke === 'function');
    el.hostState.textContent = (host || hasTauri) ? 'OTools 宿主已连接' : '独立预览（浏览器）';
    // 宿主主题通过 html.dark / html.light 切换；监听变化实时跟随
    try {
      var observer = new MutationObserver(function () { /* CSS 变量由 class 自动生效 */ });
      observer.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });
    } catch (e) { /* noop */ }
  }

  function init() {
    ['tabs', 'search', 'btnClearSearch', 'rankBody', 'emptyState', 'benchNote', 'benchSource', 'resultCount',
      'checkAll', 'sortRank', 'sortName', 'sortScore', 'compareBar', 'selectedCount', 'selectedChips',
      'btnClearSelection', 'btnCompare', 'baselineSelect', 'compareContent', 'toast',
      'btnQuickTest', 'btnRunTest', 'testContent', 'btnData', 'btnExportCsv', 'btnExportJson',
      'btnRestore', 'btnLoadSnapshot', 'btnImport', 'importText', 'importFile', 'importResult', 'btnExportCompare',
      'btnHistory', 'btnHistoryInCompare', 'btnSaveCompare', 'btnClearHistory', 'historyContent',
      'datasetMeta', 'sourceNote', 'hostState', 'btnResetSearch'].forEach(function (id) { el[id] = $(id); });

    detectHost();
    bindEvents();
    renderAll();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})(typeof window !== 'undefined' ? window : globalThis);
