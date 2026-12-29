/*!
 * 啾咪数独 · 主界面（对应小程序 pages/home/home.js）
 */
(function () {
  "use strict";

  var Solver = window.MeowSolver || window.Solver; // web 版 solver.js 的 UMD 全局名是 MeowSolver

  var page = document.getElementById("page");

  function toast(msg) {
    var t = document.createElement("div");
    t.className = "toast";
    t.textContent = msg;
    document.body.appendChild(t);
    setTimeout(function () { t.classList.add("fade"); }, 1200);
    setTimeout(function () { t.remove(); }, 1600);
  }

  function applyTheme(key) {
    var t = Themes.byKey(key);
    page.className = "page theme-" + t.key;
    document.body.className = "theme-" + t.key;
  }

  function refreshSkin() {
    var s = Store.load();
    var skin = Skins.byId(s.settings.skin);
    document.getElementById("top-skin-icon").src = skin.icon;
    document.getElementById("skin-entry-icon").src = skin.icon;
    document.getElementById("skin-entry-title").textContent = skin.name + " · 角色与主题";
  }

  function refresh() {
    var s = Store.load();
    applyTheme(s.settings.theme || "amber");
    refreshSkin();
    var stars = 0;
    for (var k in s.stars) stars += s.stars[k] || 0;
    document.getElementById("hero-sub").textContent =
      "进度 " + (s.unlocked || 1) + "/" + Bank.total() + " 关 · 总星数 " + stars + " ⭐";
    document.getElementById("start-sub").textContent = "第 " + (s.current || 1) + " 关";
  }

  /* ---------------- 导航 ---------------- */

  document.getElementById("btn-start").addEventListener("click", function () {
    var s = Store.load();
    var cur = Math.min(s.current || 1, Bank.total());
    if (s.active && s.active.gid !== cur) s.active = null;
    s.current = cur;
    Store.save(s);
    location.href = "game.html";
  });

  document.getElementById("btn-levels").addEventListener("click", function () {
    location.href = "levels.html";
  });

  /* ---------------- 角色与主题弹窗 ---------------- */

  function openSkinTheme() {
    SkinThemeModal.open({
      onChange: function (d) {
        if (d.theme) applyTheme(d.theme.key);
        refreshSkin();
      },
      onClose: refresh,
    });
  }
  document.getElementById("btn-skin-top").addEventListener("click", openSkinTheme);
  document.getElementById("btn-skin-entry").addEventListener("click", openSkinTheme);

  /* ---------------- 逐步推导（按当前关卡） ---------------- */

  var deducing = false;
  document.getElementById("btn-deduce").addEventListener("click", function () {
    if (deducing) return;
    var s = Store.load();
    var gid = Math.min(s.current || 1, Bank.total());
    var loc = Bank.mapGlobal(gid);
    deducing = true;
    document.getElementById("btn-deduce").textContent = "推演中…";
    Bank.getLevel(loc.key, loc.pos).then(function (lv) {
      var d = Solver.deduce(lv.regions, lv.n, { givens: [] });
      var html = "";
      for (var i = 0; i < d.steps.length; i++) {
        var st = d.steps[i];
        var where = "";
        for (var j = 0; j < st.cells.length; j++) {
          if (j) where += "、";
          where += "R" + (st.cells[j][0] + 1) + "C" + (st.cells[j][1] + 1);
        }
        var isPlace = st.type === "place" || st.type === "given";
        html += '<div class="step ' + (isPlace ? "place" : "elim") + '">' +
          '<span class="step-where">' + where + '</span> ' +
          '<span class="step-verb">' + (isPlace ? "放猫" : "排除") + '</span> ' +
          '<span class="step-reason">' + st.reason + "</span></div>";
      }
      document.getElementById("steps-level").textContent = gid;
      document.getElementById("steps-count").textContent = d.steps.length;
      document.getElementById("steps-scroll").innerHTML = html;
      document.getElementById("steps-mask").style.display = "flex";
      document.getElementById("btn-steps-close").focus();
    }).catch(function () {
      toast("关卡加载失败");
    }).then(function () {
      deducing = false;
      document.getElementById("btn-deduce").textContent = "📖 逐步推导当前关卡";
    });
  });

  document.getElementById("btn-steps-close").addEventListener("click", function () {
    document.getElementById("steps-mask").style.display = "none";
  });
  document.getElementById("steps-mask").addEventListener("click", function (e) {
    if (e.target === this) this.style.display = "none";
  });

  /* 键盘导航：div[role=button] 支持 Enter/Space，Esc 关闭推导弹窗并归还焦点 */
  document.addEventListener("keydown", function (e) {
    var stepsMask = document.getElementById("steps-mask");
    if (e.key === "Escape" && stepsMask.style.display === "flex") {
      stepsMask.style.display = "none";
      document.getElementById("btn-deduce").focus();
      return;
    }
    if ((e.key === "Enter" || e.key === " ") && e.target && e.target.getAttribute("role") === "button") {
      e.preventDefault();
      e.target.click();
    }
  });

  refresh();
})();
