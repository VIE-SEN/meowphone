/*!
 * 题库加载与统一模型
 *
 *   apk       App 官方题库 —— 从安装包 assets/resources/levels 解密提取，
 *             27237 关，按「模式 + 尺寸」分成 30 个分片按需加载
 *   generated 在线版 600 关 —— 与 meowdokuguide.org/play 使用同一套确定性种子生成器
 *   guide     App 攻略 500 关 —— 抓取自 meowdokuguide.org 关卡图解页
 */
(function (root) {
  "use strict";

  var DEFAULT_PALETTE = [
    "#F7CF5C", "#78B7EC", "#F28B86", "#7FCF92", "#B994E8",
    "#F7A35C", "#60C9D4", "#EB8EB9", "#BCD96A", "#8A9CEB",
    "#D4A97E", "#74CCB0", "#ABB9CC",
  ];

  var BANKS = {
    apk: { label: "App 官方题库", ready: false, groups: [], shards: {} },
    generated: { label: "在线版 600 关", ready: false, byDiff: { easy: [], medium: [], hard: [] } },
    guide: { label: "App 攻略 500 关", ready: false, order: [] },
  };

  function load(url) {
    return fetch(url).then(function (res) {
      if (!res.ok) throw new Error("无法加载 " + url + " (" + res.status + ")");
      return res.json();
    });
  }

  function init() {
    return Promise.all([
      load("data/apk/index.json").then(function (data) {
        BANKS.apk.groups = data.groups;
        BANKS.apk.ready = true;
      }),
      load("data/levels_generated.json").then(function (data) {
        data.levels.forEach(function (lv) {
          BANKS.generated.byDiff[lv.difficulty].push(lv);
        });
        BANKS.generated.ready = true;
      }),
      load("data/levels_guide.json").then(function (data) {
        BANKS.guide.order = data.levels;
        BANKS.guide.ready = true;
      }),
    ]);
  }

  /* ---------------- apk 题库（分片懒加载） ---------------- */

  function apkGroups() {
    return BANKS.apk.groups;
  }

  function apkGroup(key) {
    return BANKS.apk.groups.find(function (g) { return g.key === key; }) || null;
  }

  function loadApkShard(key) {
    if (BANKS.apk.shards[key]) return Promise.resolve(BANKS.apk.shards[key]);
    var g = apkGroup(key);
    if (!g) return Promise.reject(new Error("未知的关卡组：" + key));
    return load("data/apk/" + g.file).then(function (rows) {
      BANKS.apk.shards[key] = rows;
      return rows;
    });
  }

  /* ---------------- 统一选关列表 ---------------- */

  /**
   * 返回当前题库 + 分组的关卡列表描述。
   * apk 题库在分片未加载时，先返回 null（由调用方触发加载）。
   */
  function listFor(bankName, groupKey) {
    if (bankName === "apk") {
      var rows = BANKS.apk.shards[groupKey];
      if (!rows) return null;
      return rows;
    }
    if (bankName === "guide") return BANKS.guide.order;
    return BANKS.generated.byDiff[groupKey] || [];
  }

  function getLevel(bankName, groupKey, order) {
    if (bankName === "apk") {
      var rows = BANKS.apk.shards[groupKey];
      if (!rows) return null;
      var row = rows[order - 1];
      if (!row) return null;
      row.ord = order; // 供 normalize 生成关卡序号
      return row;
    }
    if (bankName === "guide") {
      return BANKS.guide.order.find(function (l) { return l.id === order; }) || null;
    }
    var list = BANKS.generated.byDiff[groupKey] || [];
    return list.find(function (l) { return l.level === order; }) || null;
  }

  /** 把三种题库统一成同一个关卡模型 */
  function normalize(lv, bankName) {
    if (!lv) return null;
    var n = lv.n;
    var solution;
    var regions;
    if (bankName === "apk") {
      regions = lv.r;
      solution = lv.s.map(function (p) { return [p[0], p[1]]; });
    } else {
      regions = lv.regions;
      if (bankName === "guide") {
        solution = lv.solution.map(function (p) { return [p[0], p[1]]; });
      } else {
        solution = lv.solution.map(function (col, row) { return [row, col]; });
      }
    }
    var colors = lv.colors && lv.colors.length === n
      ? lv.colors.slice()
      : DEFAULT_PALETTE.slice(0, n);
    return {
      key: bankName === "apk"
        ? "apk:" + lv.i
        : bankName === "guide"
        ? "guide:" + lv.id
        : lv.id,
      bank: bankName,
      n: n,
      regions: regions,
      colors: colors,
      solution: solution,
      givens: bankName === "apk" ? [] : (lv.givens || []).map(function (p) { return [p[0], p[1]]; }),
      difficulty: bankName === "apk" ? ("官方 " + (lv.k || "-") + " 级") : lv.difficulty,
      difficultyKey: bankName === "apk" ? String(lv.k || "") : lv.difficulty,
      level: bankName === "apk" ? (lv.ord || lv.i + 1) : bankName === "guide" ? lv.id : lv.level,
      hearts: 3,
      hints: 1,
      sizeText: n + "×" + n,
    };
  }

  root.Bank = {
    init: init,
    BANKS: BANKS,
    apkGroups: apkGroups,
    apkGroup: apkGroup,
    loadApkShard: loadApkShard,
    listFor: listFor,
    getLevel: getLevel,
    normalize: normalize,
    DEFAULT_PALETTE: DEFAULT_PALETTE,
  };
})(window);
