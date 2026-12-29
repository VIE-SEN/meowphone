/*!
 * 角色皮肤表（与小程序 miniprogram/data/skins.js 同一份配置，路径换成 H5 版）
 *   icon  角色图（棋盘、进度条、规则卡）
 *   pass  成功动画（.gif 用 img 播放，.mp4 自动改用 video 播放）
 *   fail  失败动画（规则同上）
 * 想换动画：改这里的路径，或把新文件放进 images/ 后填对应文件名
 */
var Skins = (function () {
  var RAW = [
    { id: 1, name: "橘猫猫",   icon: "images/1.webp" },
    { id: 2, name: "绅士猫", icon: "images/2.webp" },
    { id: 3, name: "笔芯猫",   icon: "images/3.webp" },
    { id: 4, name: "💗猫", icon: "images/4.webp" },
    { id: 5, name: "蛙王子", icon: "images/5.webp" },
    { id: 6, name: "暖心猪", icon: "images/6.webp" },
    { id: 7, name: "企鹅仔", icon: "images/7.webp" },
    { id: 8, name: "企鹅宝", icon: "images/8.webp" },
    { id: 9, name: "啾咪兔",   icon: "images/9.webp" },
  ];
  var PASS = "images/pass.mp4";
  var FAIL = "images/fail.mp4";

  function isVideo(src) {
    return /\.(mp4|webm|mov)$/i.test(String(src || ""));
  }

  var LIST = RAW.map(function (s) {
    return {
      id: s.id,
      name: s.name,
      icon: s.icon,
      pass: PASS,
      fail: FAIL,
      passIsVideo: isVideo(PASS),
      failIsVideo: isVideo(FAIL),
    };
  });

  function byId(id) {
    for (var i = 0; i < LIST.length; i++) {
      if (LIST[i].id === id) return LIST[i];
    }
    return LIST[LIST.length - 1];
  }

  return { LIST: LIST, byId: byId, isVideo: isVideo };
})();
