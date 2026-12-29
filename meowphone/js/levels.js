/*!
 * 啾咪数独 · 选关页（对应小程序 pages/levels/levels.js）
 * 官方题库 27237 关，按「模式 + 尺寸」分 30 组，组内分页浏览，网格左右居中。
 */
(function () {
  "use strict";

  var PAGE = 150; // 每页渲染的关卡数

  var page = document.getElementById("page");
  var state = { gi: 0, page: 1, pageCount: 1 };

  function toast(msg) {
    var t = document.createElement("div");
    t.className = "toast";
    t.textContent = msg;
    document.body.appendChild(t);
    setTimeout(function () { t.classList.add("fade"); }, 1200);
    setTimeout(function () { t.remove(); }, 1600);
  }

  function groupIndex(key) {
    for (var i = 0; i < Bank.GROUPS.length; i++) {
      if (Bank.GROUPS[i].key === key) return i;
    }
    return 0;
  }

  function renderGroups() {
    var sel = document.getElementById("group-select");
    sel.innerHTML = Bank.GROUPS.map(function (g, i) {
      return '<option value="' + i + '">' + g.modeName + " " + g.n + "×" + g.n + "（" + g.count + " 关）</option>";
    }).join("");
    sel.value = state.gi;
  }

  function rebuild() {
    var s = Store.load();
    var g = Bank.GROUPS[state.gi];
    state.pageCount = Math.max(1, Math.ceil(g.count / PAGE));
    state.page = Math.min(state.page, state.pageCount);
    var items = [];
    var totalStars = 0;
    for (var key in s.stars) totalStars += s.stars[key] || 0;
    var start = (state.page - 1) * PAGE + 1;
    var end = Math.min(g.count, start + PAGE - 1);
    for (var pos = start; pos <= end; pos++) {
      var gid = g.off + pos - 1;
      var stars = s.stars["g" + gid] || 0;
      var locked = gid > s.unlocked;
      var now = gid === s.current;
      items.push(
        '<div class="lv' + (locked ? " locked" : "") + (now ? " now" : "") + '" data-gid="' + gid + '">' +
        (locked ? '<div class="lv-lock">🔒</div>' : '<div class="lv-num">' + gid + "</div>") +
        (stars > 0
          ? '<div class="lv-stars">' + "★★★".slice(0, stars) + "</div>"
          : '<div class="lv-size">' + g.n + "×" + g.n + "</div>") +
        "</div>"
      );
    }
    document.getElementById("grid").innerHTML = items.join("");
    document.getElementById("pg-txt").textContent = "第 " + state.page + "/" + state.pageCount + " 页";
    document.getElementById("btn-prev").classList.toggle("dis", state.page <= 1);
    document.getElementById("btn-next").classList.toggle("dis", state.page >= state.pageCount);
    document.getElementById("sum-main").textContent = "进度 " + (s.unlocked || 1) + "/" + Bank.total() + " 关";
    document.getElementById("sum-fill").style.width = Math.min(100, Math.round(((s.unlocked || 1) / Bank.total()) * 1000) / 10) + "%";
    document.getElementById("sum-sub").textContent = "总星数 " + totalStars + " ⭐ · 通过上一关解锁下一关";
    document.getElementById("btn-continue").textContent = "继续闯关 ▶ 第 " + (s.current || 1) + " 关";
    document.getElementById("foot").textContent =
      g.modeName + " " + g.n + "×" + g.n + " · 共 " + g.count + " 关 · " +
      "全局第 " + g.off + " ~ " + (g.off + g.count - 1) + " 关";
  }

  /* ---------------- 交互 ---------------- */

  document.getElementById("group-select").addEventListener("change", function (e) {
    state.gi = Number(e.target.value);
    state.page = 1;
    rebuild();
  });

  document.getElementById("btn-prev").addEventListener("click", function () {
    if (state.page <= 1) return;
    state.page--;
    rebuild();
  });

  document.getElementById("btn-next").addEventListener("click", function () {
    if (state.page >= state.pageCount) return;
    state.page++;
    rebuild();
  });

  document.getElementById("jump").addEventListener("keydown", function (e) {
    if (e.key !== "Enter") return;
    var v = Number(this.value);
    if (!v || v < 1 || v > Bank.total()) {
      toast("关卡号 1 ~ " + Bank.total());
      return;
    }
    var loc = Bank.mapGlobal(v);
    state.gi = groupIndex(loc.key);
    state.page = Math.max(1, Math.ceil(loc.pos / PAGE));
    renderGroups();
    rebuild();
    if (v > Store.load().unlocked) toast("该关还未解锁");
  });

  function goGame(gid) {
    var s = Store.load();
    if (gid > s.unlocked) {
      toast("先通过第 " + s.unlocked + " 关");
      return;
    }
    s.current = gid;
    if (s.active && s.active.gid !== gid) s.active = null;
    Store.save(s);
    location.href = "game.html";
  }

  document.getElementById("grid").addEventListener("click", function (e) {
    var lv = e.target.closest ? e.target.closest(".lv") : null;
    if (lv) goGame(Number(lv.dataset.gid));
  });

  document.getElementById("btn-continue").addEventListener("click", function () {
    var s = Store.load();
    s.current = Math.min(s.current || 1, Bank.total());
    if (s.active && s.active.gid !== s.current) s.active = null;
    Store.save(s);
    location.href = "game.html";
  });

  document.getElementById("btn-back-home").addEventListener("click", function () {
    location.href = "index.html";
  });

  /* 键盘导航：div[role=button] 支持 Enter/Space */
  document.addEventListener("keydown", function (e) {
    if ((e.key === "Enter" || e.key === " ") && e.target && e.target.getAttribute("role") === "button") {
      e.preventDefault();
      e.target.click();
    }
  });

  /* ---------------- 启动 ---------------- */

  var s = Store.load();
  page.className = "page theme-" + Themes.byKey(s.settings.theme || "amber").key;
  document.body.className = "theme-" + Themes.byKey(s.settings.theme || "amber").key;
  // 默认定位到当前关所在分组
  var loc = Bank.mapGlobal(s.current || 1);
  state.gi = groupIndex(loc.key);
  state.page = Math.max(1, Math.ceil(loc.pos / PAGE));
  renderGroups();
  rebuild();
})();
