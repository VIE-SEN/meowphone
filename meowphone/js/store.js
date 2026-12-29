/*!
 * 存档：localStorage 封装（与小程序版同结构）
 * 结构：
 *   current   当前闯到的全局关卡号（1..27237）
 *   unlocked  已解锁的最高全局关卡
 *   stars     {"g1":3,...} 每关最高星级
 *   best      {"g1":秒,...} 每关最佳用时
 *   streak    连胜数
 *   settings  {autoMark, skin, theme}
 *   active    进行中的一局（棋面快照，含剩余时间）
 */
var Store = (function () {
  var KEY = "meowdoku.h5.v1";

  function defaults() {
    return {
      current: 1,
      unlocked: 1,
      stars: {},
      best: {},
      streak: 0,
      settings: { autoMark: true, skin: 9, theme: "amber" },
      active: null,
    };
  }

  function load() {
    try {
      var raw = localStorage.getItem(KEY);
      if (!raw) return defaults();
      var parsed = JSON.parse(raw);
      var d = defaults();
      for (var k in d) {
        if (parsed[k] !== undefined) d[k] = parsed[k];
      }
      if (!d.settings) d.settings = { autoMark: true, skin: 9, theme: "amber" };
      if (d.settings.skin === undefined) d.settings.skin = 9;
      if (d.settings.theme === undefined) d.settings.theme = "amber";
      return d;
    } catch (e) {
      return defaults();
    }
  }

  function save(s) {
    try {
      localStorage.setItem(KEY, JSON.stringify(s));
    } catch (e) {
      /* 隐私模式下忽略 */
    }
  }

  function reset() {
    try {
      localStorage.removeItem(KEY);
    } catch (e) {
      /* 忽略 */
    }
  }

  return { load: load, save: save, reset: reset };
})();
