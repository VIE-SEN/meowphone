/*!
 * 官方题库（27237 关）：直接加载 web/data/apk 的 JSON 分片
 * 分片字段：{i, n(尺寸), r(区域 2D), s(答案 [[r,c]...]), k(难度 1-5), t}
 * 服务根目录需为 meowdoku（启动手机版.bat 已处理）
 */
var Bank = (function () {
  var GROUPS = [
    { key: "standard-4",  modeName: "标准",     n: 4,  count: 36,   off: 1 },
    { key: "standard-5",  modeName: "标准",     n: 5,  count: 49,   off: 37 },
    { key: "standard-6",  modeName: "标准",     n: 6,  count: 913,  off: 86 },
    { key: "standard-7",  modeName: "标准",     n: 7,  count: 1929, off: 999 },
    { key: "standard-8",  modeName: "标准",     n: 8,  count: 2440, off: 2928 },
    { key: "standard-9",  modeName: "标准",     n: 9,  count: 2551, off: 5368 },
    { key: "standard-10", modeName: "标准",     n: 10, count: 2504, off: 7919 },
    { key: "standard-12", modeName: "标准",     n: 12, count: 800,  off: 10423 },
    { key: "gc-6",        modeName: "GC 模式",  n: 6,  count: 121,  off: 11223 },
    { key: "gc-8",        modeName: "GC 模式",  n: 8,  count: 797,  off: 11344 },
    { key: "gc-9",        modeName: "GC 模式",  n: 9,  count: 741,  off: 12141 },
    { key: "gc-10",       modeName: "GC 模式",  n: 10, count: 1163, off: 12882 },
    { key: "gc-11",       modeName: "GC 模式",  n: 11, count: 1445, off: 14045 },
    { key: "gc-12",       modeName: "GC 模式",  n: 12, count: 902,  off: 15490 },
    { key: "lk-7",        modeName: "LK 模式",  n: 7,  count: 1469, off: 16392 },
    { key: "lk-8",        modeName: "LK 模式",  n: 8,  count: 2368, off: 17861 },
    { key: "lk-9",        modeName: "LK 模式",  n: 9,  count: 2502, off: 20229 },
    { key: "lk-10",       modeName: "LK 模式",  n: 10, count: 2403, off: 22731 },
    { key: "lk-11",       modeName: "LK 模式",  n: 11, count: 70,   off: 25134 },
    { key: "lk-12",       modeName: "LK 模式",  n: 12, count: 726,  off: 25204 },
    { key: "sp-9",        modeName: "SP 模式",  n: 9,  count: 166,  off: 25930 },
    { key: "sp-10",       modeName: "SP 模式",  n: 10, count: 219,  off: 26096 },
    { key: "sp-7",        modeName: "SP 模式",  n: 7,  count: 16,   off: 26315 },
    { key: "sp-8",        modeName: "SP 模式",  n: 8,  count: 81,   off: 26331 },
    { key: "sp-4",        modeName: "SP 模式",  n: 4,  count: 2,    off: 26412 },
    { key: "sp-6",        modeName: "SP 模式",  n: 6,  count: 4,    off: 26414 },
    { key: "onefish-7",   modeName: "一键消除", n: 7,  count: 2,    off: 26418 },
    { key: "onefish-8",   modeName: "一键消除", n: 8,  count: 314,  off: 26420 },
    { key: "onefish-9",   modeName: "一键消除", n: 9,  count: 302,  off: 26734 },
    { key: "onefish-10",  modeName: "一键消除", n: 10, count: 202,  off: 27036 },
  ];

  var PALETTE = [
    "#F7CF5C", "#78B7EC", "#F28B86", "#7FCF92", "#B994E8", "#F7A35C",
    "#60C9D4", "#EB8EB9", "#BCD96A", "#8A9CEB", "#D4A97E", "#74CCB0", "#ABB9CC",
  ];

  var TOTAL = 27237;
  var cache = {};

  function total() { return TOTAL; }

  function mapGlobal(gid) {
    if (gid < 1) gid = 1;
    if (gid > TOTAL) gid = TOTAL;
    for (var i = GROUPS.length - 1; i >= 0; i--) {
      if (gid >= GROUPS[i].off) {
        return { key: GROUPS[i].key, pos: gid - GROUPS[i].off + 1, group: GROUPS[i] };
      }
    }
    return { key: GROUPS[0].key, pos: 1, group: GROUPS[0] };
  }

  function loadGroup(key) {
    if (cache[key]) return Promise.resolve(cache[key]);
    return fetch("../web/data/apk/" + key + ".json")
      .then(function (res) {
        if (!res.ok) throw new Error("HTTP " + res.status);
        return res.json();
      })
      .then(function (list) {
        cache[key] = list;
        return list;
      });
  }

  function getLevel(key, pos) {
    return loadGroup(key).then(function (list) {
      if (!list || !list[pos - 1]) throw new Error("关卡不存在");
      var d = list[pos - 1];
      return { n: d.n, rank: d.k, regions: d.r, solution: d.s };
    });
  }

  return { GROUPS: GROUPS, PALETTE: PALETTE, total: total, mapGlobal: mapGlobal, loadGroup: loadGroup, getLevel: getLevel };
})();
