/**
 * CPU 性能离线参考数据集（otools-cpu-bench）
 * ------------------------------------------------------------------
 * 数据口径（全部为公开榜单核实值，不含估填）：
 *   - Geekbench 6 / Cinebench R23：cpu-monkey.com 公开 benchmark 榜的数据库平均值
 *     · GB6 榜更新：2026-10-03；R23 榜更新：2025-12-04
 *     · 榜单页：cpu_benchmark-geekbench_6_multi_core / _single_core
 *              cpu_benchmark-cinebench_r23_multi_core / _single_core
 *     · 另含 cpu-monkey 的 CPU 对比页与排行页相同口径数值（如 14900KS、9950X、Ultra 9 285K）
 *   - 安兔兔：chipdb.cc（原 cpudb.cc）AnTuTu 10 移动/平板 SoC 总分榜，更新 2026-12-23
 *     注意：这是 SoC 总分（CPU+GPU+内存+UX），并非纯 CPU 子项
 *   - 未收录到公开榜分数的项一律留空，界面显示「—」，不做任何推算或估填
 *
 * 紧凑表字段：
 * [id, name, brand, cores, threads, gb6Multi, gb6Single, cb23Multi, cb23Single, antutu]
 */
(function (global) {
  'use strict';

  var BENCHMARKS = [
    {
      key: 'gb6Multi',
      label: 'Geekbench 6 多核',
      short: 'GB6 多核',
      note: '多核生产力与并发性能 · cpu-monkey 数据库平均值（2026-10-03）',
      sourceName: 'cpu-monkey · GB6 多核榜',
      sourceUrl: 'https://www.cpu-monkey.com/en/cpu_benchmark-geekbench_6_multi_core'
    },
    {
      key: 'gb6Single',
      label: 'Geekbench 6 单核',
      short: 'GB6 单核',
      note: '单线程响应性能 · cpu-monkey 数据库平均值（2026-10-03）',
      sourceName: 'cpu-monkey · GB6 单核榜',
      sourceUrl: 'https://www.cpu-monkey.com/en/cpu_benchmark-geekbench_6_single_core'
    },
    {
      key: 'cb23Multi',
      label: 'Cinebench R23 多核',
      short: 'R23 多核',
      note: '全核渲染负载 · cpu-monkey 数据库平均值（2025-12-04）',
      sourceName: 'cpu-monkey · R23 多核榜',
      sourceUrl: 'https://www.cpu-monkey.com/en/cpu_benchmark-cinebench_r23_multi_core'
    },
    {
      key: 'cb23Single',
      label: 'Cinebench R23 单核',
      short: 'R23 单核',
      note: '单核渲染负载 · cpu-monkey 数据库平均值（2025-12-04）',
      sourceName: 'cpu-monkey · R23 单核榜',
      sourceUrl: 'https://www.cpu-monkey.com/en/cpu_benchmark-cinebench_r23_single_core'
    },
    {
      key: 'antutu',
      label: '安兔兔 V10',
      short: '安兔兔',
      note: '移动/平板 SoC 总分（含 CPU/GPU/内存/UX，非纯 CPU 子项）· chipdb.cc（2026-12-23）',
      sourceName: 'chipdb.cc · AnTuTu 10 榜',
      sourceUrl: 'https://www.chipdb.cc/ladder/soc/antutu_10'
    }
  ];

  // 用户参考截图中的 Geekbench 6 多核前 9 名（口径未公开，可能高于数据库平均值）
  var REFERENCE_SNAPSHOT = [
    ['ref-14900ks', 'Intel Core i9 14900KS', 'Intel', 24, 32, 25909],
    ['ref-7985wx', 'AMD Threadripper PRO 7985WX', 'AMD', 64, 128, 24780],
    ['ref-9474f', 'AMD EPYC 9474F', 'AMD', 48, 96, 23699],
    ['ref-9274f', 'AMD EPYC 9274F', 'AMD', 24, 48, 23051],
    ['ref-14900', 'Intel Core i9 14900', 'Intel', 24, 32, 23021],
    ['ref-14900f', 'Intel Core i9 14900F', 'Intel', 24, 32, 23010],
    ['ref-9654p', 'AMD EPYC 9654P', 'AMD', 96, 192, 22897],
    ['ref-emb-9654p', 'AMD EPYC Embedded 9654P', 'AMD', 96, 192, 22897],
    ['ref-w9-3475x', 'Intel Xeon w9-3475X', 'Intel', 36, 72, 22757]
  ];

  var ROWS = [
    // ---- Intel：cpu-monkey 核实值 ----
    ['intel-i9-14900ks', 'Intel Core i9-14900KS', 'Intel', 24, 32, 23839, 3341, 40976, 2398, null],
    ['intel-i9-14900k', 'Intel Core i9-14900K', 'Intel', 24, 32, 23051, null, null, 2358, null],
    ['intel-i9-14900kf', 'Intel Core i9-14900KF', 'Intel', 24, 32, null, null, null, 2358, null],
    ['intel-i9-14900', 'Intel Core i9-14900', 'Intel', 24, 32, 20495, null, null, 2242, null],
    ['intel-i9-14900f', 'Intel Core i9-14900F', 'Intel', 24, 32, null, null, null, 2242, null],
    ['intel-i9-13900k', 'Intel Core i9-13900K', 'Intel', 24, 32, null, null, null, 2241, null],
    ['intel-i9-13900kf', 'Intel Core i9-13900KF', 'Intel', 24, 32, null, null, null, 2241, null],
    ['intel-i9-13900ks', 'Intel Core i9-13900KS', 'Intel', 24, 32, null, null, null, 2317, null],
    ['intel-ultra9-285k', 'Intel Core Ultra 9 285K', 'Intel', 24, 24, 25870, null, null, 2380, null],
    ['intel-ultra9-285', 'Intel Core Ultra 9 285', 'Intel', 24, 24, 18446, null, null, null, null],
    ['intel-ultra9-290hx-plus', 'Intel Core Ultra 9 290HX Plus', 'Intel', 24, 24, 21065, null, null, null, null],
    ['intel-ultra9-285hx', 'Intel Core Ultra 9 285HX', 'Intel', 24, 24, 20755, null, null, null, null],
    ['intel-ultra7-270k-plus', 'Intel Core Ultra 7 270K Plus', 'Intel', 24, 24, 25311, null, null, null, null],
    ['intel-ultra7-265k', 'Intel Core Ultra 7 265K', 'Intel', 20, 20, 21640, null, null, 2261, null],
    ['intel-ultra7-265kf', 'Intel Core Ultra 7 265KF', 'Intel', 20, 20, null, null, null, 2261, null],
    ['intel-ultra7-265', 'Intel Core Ultra 7 265', 'Intel', 20, 20, 20735, null, null, null, null],
    ['intel-ultra5-250k-plus', 'Intel Core Ultra 5 250K Plus', 'Intel', 18, 18, 19610, null, null, 2356, null],
    ['intel-ultra5-245kf', 'Intel Core Ultra 5 245KF', 'Intel', 14, 14, null, null, null, 2380, null],
    ['intel-ultra5-245k', 'Intel Core Ultra 5 245K', 'Intel', 14, 14, 17766, null, null, null, null],
    ['intel-ultra5-245', 'Intel Core Ultra 5 245', 'Intel', 14, 14, 17990, null, null, null, null],
    ['intel-ultra5-235', 'Intel Core Ultra 5 235', 'Intel', 14, 14, 17712, null, null, null, null],
    ['intel-ultra5-225', 'Intel Core Ultra 5 225', 'Intel', 10, 10, 15340, null, null, null, null],
    ['intel-ultrax9-388h', 'Intel Core Ultra X9 388H', 'Intel', 16, 16, 17133, null, null, null, null],
    ['intel-i7-14700k', 'Intel Core i7-14700K', 'Intel', 20, 28, 19560, null, null, null, null],
    ['intel-i7-14700', 'Intel Core i7-14700', 'Intel', 20, 28, 18873, null, null, null, null],
    ['intel-i5-14600k', 'Intel Core i5-14600K', 'Intel', 14, 20, 17190, null, null, null, null],
    ['intel-i5-14400f', 'Intel Core i5-14400F', 'Intel', 10, 16, 13682, null, null, null, null],
    ['intel-i3-14100f', 'Intel Core i3-14100F', 'Intel', 4, 8, 8720, null, null, null, null],
    ['intel-i3-13100f', 'Intel Core i3-13100F', 'Intel', 4, 8, 7943, null, null, null, null],
    ['intel-i3-12100f', 'Intel Core i3-12100F', 'Intel', 4, 8, 7428, null, null, null, null],
    ['intel-i3-12100t', 'Intel Core i3-12100T', 'Intel', 4, 8, 6532, 2102, null, null, null],
    ['intel-i9-12900k', 'Intel Core i9-12900K', 'Intel', 16, 24, null, null, 27472, 1997, null],
    ['intel-i9-12900f', 'Intel Core i9-12900F', 'Intel', 16, 24, null, null, 26455, 1988, null],
    ['intel-xeon-w9-3495x', 'Intel Xeon w9-3495X', 'Intel', 56, 112, 26114, null, 72560, null, null],
    ['intel-xeon-w7-2495x', 'Intel Xeon w7-2495X', 'Intel', 24, 48, 25869, null, null, null, null],
    ['intel-xeon-8280l', 'Intel Xeon Platinum 8280L', 'Intel', 28, 56, null, null, 49876, null, null],
    ['intel-i5-9600', 'Intel Core i5-9600', 'Intel', 6, 6, 5602, 1486, null, null, null],
    ['intel-i7-2600s', 'Intel Core i7-2600S', 'Intel', 4, 8, null, 703, null, null, null],

    // ---- AMD：cpu-monkey 核实值 ----
    ['amd-tr-pro-9985wx', 'AMD Ryzen Threadripper PRO 9985WX', 'AMD', 64, 128, 32617, null, null, null, null],
    ['amd-tr-pro-9975wx', 'AMD Ryzen Threadripper PRO 9975WX', 'AMD', 32, 64, 30980, null, 83982, 2268, null],
    ['amd-tr-9980x', 'AMD Ryzen Threadripper 9980X', 'AMD', 64, 128, 30320, null, null, null, null],
    ['amd-tr-9970x', 'AMD Ryzen Threadripper 9970X', 'AMD', 32, 64, 29244, null, null, null, null],
    ['amd-tr-pro-9965wx', 'AMD Ryzen Threadripper PRO 9965WX', 'AMD', 24, 48, 27520, null, null, null, null],
    ['amd-tr-7980x', 'AMD Ryzen Threadripper 7980X', 'AMD', 64, 128, 26562, null, 98322, null, null],
    ['amd-tr-9960x', 'AMD Ryzen Threadripper 9960X', 'AMD', 24, 48, 25340, null, null, null, null],
    ['amd-tr-7970x', 'AMD Ryzen Threadripper 7970X', 'AMD', 32, 64, 25442, null, 65269, null, null],
    ['amd-tr-pro-7985wx', 'AMD Ryzen Threadripper PRO 7985WX', 'AMD', 64, 128, 24780, null, null, null, null],
    ['amd-tr-pro-7995wx', 'AMD Ryzen Threadripper PRO 7995WX', 'AMD', 96, 192, null, null, 100295, null, null],
    ['amd-tr-pro-5995wx', 'AMD Ryzen Threadripper PRO 5995WX', 'AMD', 64, 128, null, null, 65112, null, null],
    ['amd-tr-pro-3995wx', 'AMD Ryzen Threadripper PRO 3995WX', 'AMD', 64, 128, null, null, 64355, null, null],
    ['amd-tr-3990x', 'AMD Ryzen Threadripper 3990X', 'AMD', 64, 128, null, null, 64355, null, null],
    ['amd-tr-pro-5975wx', 'AMD Ryzen Threadripper PRO 5975WX', 'AMD', 32, 64, null, null, 53977, null, null],
    ['amd-tr-3970x', 'AMD Ryzen Threadripper 3970X', 'AMD', 32, 64, null, null, 44502, null, null],
    ['amd-tr-pro-3975wx', 'AMD Ryzen Threadripper PRO 3975WX', 'AMD', 32, 64, null, null, 42986, null, null],
    ['amd-epyc-9754', 'AMD EPYC 9754', 'AMD', 128, 256, null, null, 104584, null, null],
    ['amd-epyc-9754s', 'AMD EPYC 9754S', 'AMD', 128, 128, null, null, 52415, null, null],
    ['amd-epyc-7v12', 'AMD EPYC 7V12', 'AMD', 64, 128, null, null, 50438, null, null],
    ['amd-epyc-7763', 'AMD EPYC 7763', 'AMD', 64, 128, null, null, 61455, null, null],
    ['amd-epyc-7702', 'AMD EPYC 7702', 'AMD', 64, 128, null, null, 49035, null, null],
    ['amd-epyc-7702p', 'AMD EPYC 7702P', 'AMD', 64, 128, null, null, 49035, null, null],
    ['amd-r9-9950x', 'AMD Ryzen 9 9950X', 'AMD', 16, 32, 22430, 3410, 42871, 2262, null],
    ['amd-r9-9950x3d', 'AMD Ryzen 9 9950X3D', 'AMD', 16, 32, 22115, null, null, 2262, null],
    ['amd-r9-9950x3d2', 'AMD Ryzen 9 9950X3D2', 'AMD', 16, 32, 22910, null, 42720, 2234, null],
    ['amd-r9-9900x3d', 'AMD Ryzen 9 9900X3D', 'AMD', 12, 24, 19756, null, null, 2231, null],
    ['amd-r7-9850x3d', 'AMD Ryzen 7 9850X3D', 'AMD', 8, 16, 18968, null, null, 2261, null],
    ['amd-r7-9800x3d', 'AMD Ryzen 7 9800X3D', 'AMD', 8, 16, 18221, null, null, null, null],
    ['amd-ai-max-plus-395', 'AMD Ryzen AI Max+ 395', 'AMD', 16, 32, 22314, null, null, null, null],
    ['amd-ai-max-390', 'AMD Ryzen AI Max 390', 'AMD', 12, 24, 16250, null, null, null, null],
    ['amd-ai9-hx370', 'AMD Ryzen AI 9 HX 370', 'AMD', 12, 24, 15044, null, null, null, null],
    ['amd-ai9-365', 'AMD Ryzen AI 9 365', 'AMD', 10, 20, 13065, null, null, null, null],
    ['amd-r9-8940hx', 'AMD Ryzen 9 8940HX', 'AMD', 16, 32, 17450, null, null, null, null],
    ['amd-r5-8400f', 'AMD Ryzen 5 8400F', 'AMD', 6, 12, 11912, null, null, null, null],

    // ---- Apple：cpu-monkey（GB6/R23）+ chipdb.cc（安兔兔）----
    ['apple-m5-max', 'Apple M5 Max (18-CPU)', 'Apple', 18, 18, 29284, 4335, null, null, null],
    ['apple-m5-pro', 'Apple M5 Pro (18-CPU)', 'Apple', 18, 18, 29200, 4250, null, null, null],
    ['apple-m5-ultra', 'Apple M5 Ultra (36-CPU)', 'Apple', 36, 36, null, 4250, null, null, null],
    ['apple-m5-10', 'Apple M5 (10-CPU)', 'Apple', 10, 10, 17874, 4309, null, 2411, null],
    ['apple-m5', 'Apple M5', 'Apple', 9, 9, null, 4133, null, null, null],
    ['apple-m6', 'Apple M6', 'Apple', 12, 12, null, 4671, null, null, null],
    ['apple-m3-ultra-32', 'Apple M3 Ultra (32-CPU)', 'Apple', 32, 32, 28170, null, null, null, null],
    ['apple-m3-ultra-28', 'Apple M3 Ultra (28-CPU)', 'Apple', 28, 28, 26210, null, null, null, null],
    ['apple-m4-max', 'Apple M4 Max (16-CPU)', 'Apple', 16, 16, 26263, 4021, null, null, null],
    ['apple-m4-pro', 'Apple M4 Pro (12-CPU)', 'Apple', 12, 12, null, 3940, null, null, null],
    ['apple-m4-10', 'Apple M4 (10-CPU)', 'Apple', 10, 10, null, 3810, null, null, null],
    ['apple-m4', 'Apple M4', 'Apple', 9, 9, null, 3767, null, null, null],
    ['apple-a20-pro', 'Apple A20 Pro', 'Apple', 6, 6, 12847, 4739, null, null, null],
    ['apple-a19-pro', 'Apple A19 Pro', 'Apple', 6, 6, 10074, 3907, null, null, 2112459],
    ['apple-a19', 'Apple A19', 'Apple', 6, 6, 8844, null, null, null, 1916678],
    ['apple-a18-pro', 'Apple A18 Pro', 'Apple', 6, 6, 8492, null, null, null, 1890277],
    ['apple-a18', 'Apple A18', 'Apple', 6, 6, 8430, null, null, null, 1622118],
    ['apple-a17-pro', 'Apple A17 Pro', 'Apple', 6, 6, 7235, null, null, null, 1544984],
    ['apple-m5-ipad', 'Apple M5 (iPad)', 'Apple', null, null, null, null, null, null, 3155649],
    ['apple-m4-ipad', 'Apple M4 iPad', 'Apple', null, null, null, null, null, null, 2713488],
    ['apple-m2-ipad', 'Apple M2 iPad', 'Apple', null, null, null, null, null, null, 2188966],
    ['apple-m3-ipad', 'Apple M3 iPad', 'Apple', null, null, null, null, null, null, 2143122],
    ['apple-m1-ipad', 'Apple M1 iPad', 'Apple', null, null, null, null, null, null, 1709057],

    // ---- Qualcomm / MediaTek / Samsung / Xiaomi ----
    ['qc-x2ee', 'Qualcomm Snapdragon X2 Elite Extreme (X2E-96-100)', 'Qualcomm', 18, 18, 22712, 3953, null, null, null],
    ['qc-x2e', 'Qualcomm Snapdragon X2 Elite (X2E-88-100)', 'Qualcomm', 18, 18, 20025, null, null, null, null],
    ['qc-8elite-galaxy', 'Qualcomm Snapdragon 8 Elite for Galaxy', 'Qualcomm', 8, 8, 10216, null, null, null, null],
    ['qc-8elite', 'Qualcomm Snapdragon 8 Elite', 'Qualcomm', 8, 8, 10142, null, null, null, 3070269],
    ['qc-8elite-gen5', 'Qualcomm Snapdragon 8 Elite Gen 5', 'Qualcomm', null, null, null, null, null, null, 3115282],
    ['qc-8elite-gen4', 'Qualcomm Snapdragon 8 Elite Gen 4', 'Qualcomm', null, null, null, null, null, null, 2745854],
    ['qc-8gen5', 'Qualcomm Snapdragon 8 Gen 5', 'Qualcomm', null, null, null, null, null, null, 3561559],
    ['qc-8sgen4', 'Qualcomm Snapdragon 8s Gen 4', 'Qualcomm', null, null, null, null, null, null, 2186467],
    ['qc-8gen3', 'Qualcomm Snapdragon 8 Gen 3', 'Qualcomm', 8, 8, 7117, null, null, null, 2079542],
    ['qc-8sgen3', 'Qualcomm Snapdragon 8s Gen 3', 'Qualcomm', null, null, null, null, null, null, 1490645],
    ['qc-8gen2', 'Qualcomm Snapdragon 8 Gen 2', 'Qualcomm', 8, 8, null, null, null, null, 1534534],
    ['mtk-d9500', 'MediaTek Dimensity 9500', 'MediaTek', null, null, null, null, null, null, 4011932],
    ['mtk-d9600pro', 'MediaTek Dimensity 9600 Pro', 'MediaTek', 8, 8, null, 3758, null, null, null],
    ['mtk-d9400', 'MediaTek Dimensity 9400', 'MediaTek', null, null, null, null, null, null, 2647012],
    ['mtk-d9400e', 'MediaTek Dimensity 9400e', 'MediaTek', null, null, null, null, null, null, 2159260],
    ['mtk-d9300', 'MediaTek Dimensity 9300', 'MediaTek', 8, 8, 7426, null, null, null, 2073613],
    ['mtk-d9300p', 'MediaTek Dimensity 9300 Plus', 'MediaTek', null, null, null, null, null, null, 2056289],
    ['mtk-d8450', 'MediaTek Dimensity 8450', 'MediaTek', null, null, null, null, null, null, 1675507],
    ['mtk-d8400', 'MediaTek Dimensity 8400', 'MediaTek', null, null, null, null, null, null, 1623874],
    ['mtk-d8300', 'MediaTek Dimensity 8300', 'MediaTek', null, null, null, null, null, null, 1549153],
    ['samsung-ex2500', 'Samsung Exynos 2500', 'Samsung', null, null, null, null, null, null, 2519784],
    ['samsung-ex2400e', 'Samsung Exynos 2400e', 'Samsung', null, null, null, null, null, null, 1773931],
    ['samsung-ex2400', 'Samsung Exynos 2400', 'Samsung', null, null, null, null, null, null, 1648252],
    ['xiaomi-xring-o1', 'Xiaomi Xring O1', 'Xiaomi', null, null, null, null, null, null, 2501370]
  ];

  var FIELDS = ['gb6Multi', 'gb6Single', 'cb23Multi', 'cb23Single', 'antutu'];

  function makeAliases(name) {
    var cleaned = name.toLowerCase()
      .replace(/\b(intel|amd|apple|qualcomm|mediatek|samsung|xiaomi|core|ultra|ryzen|threadripper|pro|epyc|xeon|platinum|snapdragon|dimensity|exynos|max|cpu|gpu)\b/g, ' ')
      .replace(/[^a-z0-9]+/g, ' ').trim();
    var compact = cleaned.replace(/\s+/g, '');
    var tokens = cleaned.split(/\s+/).filter(function (t) { return t.length >= 2; });
    return Array.from(new Set([compact].concat(tokens))).filter(Boolean);
  }

  function buildCpus(rows) {
    return rows.map(function (r) {
      var scores = {};
      FIELDS.forEach(function (key, i) {
        if (r[5 + i] != null) scores[key] = r[5 + i];
      });
      return {
        id: r[0],
        name: r[1],
        brand: r[2],
        cores: r[3],
        threads: r[4],
        scores: scores,
        aliases: makeAliases(r[1])
      };
    });
  }

  var SNAPSHOT_CPUS = REFERENCE_SNAPSHOT.map(function (r) {
    return {
      id: r[0],
      name: r[1],
      brand: r[2],
      cores: r[3],
      threads: r[4],
      scores: { gb6Multi: r[5] },
      aliases: makeAliases(r[1])
    };
  });

  global.CPU_BENCH_DATA = {
    datasetVersion: '2026-12-24 核实快照',
    sourceNote: 'GB6 / R23 来自 cpu-monkey 公开 benchmark 榜的数据库平均值（GB6 2026-10-03、R23 2025-12-04）；安兔兔 V10 来自 chipdb.cc（2026-12-23），为 SoC 总分。仅收录已核实分数，空缺显示「—」。',
    benchmarks: BENCHMARKS,
    cpus: buildCpus(ROWS)
  };

  global.CPU_BENCH_SNAPSHOT = {
    datasetVersion: '参考截图快照（9 条）',
    sourceNote: '来自用户提供的参考截图，仅含 Geekbench 6 多核前 9 名；截图未公开统计口径（可能为高分/精选样本），与 cpu-monkey 数据库平均值不可直接混比。',
    benchmarks: BENCHMARKS,
    cpus: SNAPSHOT_CPUS
  };
})(typeof window !== 'undefined' ? window : globalThis);
