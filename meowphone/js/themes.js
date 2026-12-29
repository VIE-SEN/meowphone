/*!
 * 主题配色表：4 套风格（与小程序 utils/themes.js 相同元数据）
 * 具体配色变量写在 css/base.css（类名 .theme-<key>），页面根节点挂类即生效
 */
var Themes = (function () {
  var LIST = [
    {
      key: "amber", name: "琥珀奶油", desc: "暖橘与奶油，经典夜色", dark: true,
      bg: "#141210", accent: "#f7a35c", accent2: "#f7cf5c", panel: "#2b2622", text: "#f6f1e7",
      swatches: ["#141210", "#2b2622", "#f7a35c", "#f7cf5c", "#fff6e8"],
    },
    {
      key: "jade", name: "青瓷墨绿", desc: "深青底配碧玉微光", dark: true,
      bg: "#0d1b19", accent: "#3ac9a6", accent2: "#9be7cf", panel: "#16302c", text: "#eafaf4",
      swatches: ["#0d1b19", "#16302c", "#3ac9a6", "#9be7cf", "#e6fbf3"],
    },
    {
      key: "violet", name: "暮紫星夜", desc: "薰衣草紫落入夜空", dark: true,
      bg: "#161125", accent: "#9d7bff", accent2: "#d0b3ff", panel: "#241b3b", text: "#f3edff",
      swatches: ["#161125", "#241b3b", "#9d7bff", "#d0b3ff", "#f0e9ff"],
    },
    {
      key: "morning", name: "雾蓝晨光", desc: "清晨薄雾般的浅蓝白", dark: false,
      bg: "#eef3fa", accent: "#4f86f7", accent2: "#8db4ff", panel: "#ffffff", text: "#223049",
      swatches: ["#eef3fa", "#ffffff", "#4f86f7", "#8db4ff", "#223049"],
    },
  ];

  function byKey(key) {
    for (var i = 0; i < LIST.length; i++) {
      if (LIST[i].key === key) return LIST[i];
    }
    return LIST[0];
  }

  return { LIST: LIST, byKey: byKey };
})();
