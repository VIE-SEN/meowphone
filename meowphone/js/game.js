/*!
 * 啾咪数独 · 游戏页（对应小程序 pages/game/game.js，逻辑 1:1 移植）
 * 闯关模式：App 官方题库 27237 关，顺序解锁。
 * 限时：按棋盘尺寸给倒计时（最低 60 秒），超时判负。
 * 失败：答对一道数学算式可继续本关；提示用完也可答题换提示。
 * 操作：单击标 ×；双击同一格或长按放置角色（放错位置扣 1 颗生命）。
 */
(function () {
  "use strict";

  var MAX_LEVEL = Bank.total();
  var DOUBLE_TAP_MS = 350;
  var LONG_PRESS_MS = 500;
  var DIFF_NAMES = ["入门", "简单", "普通", "困难", "地狱"];

  var page = document.getElementById("page");
  var boardEl = document.getElementById("board");

  /* ---------------- 工具 ---------------- */

  function pad(v) { return v < 10 ? "0" + v : "" + v; }
  function fmt(ms) {
    var t = Math.max(0, Math.floor(ms / 1000));
    return pad(Math.floor(t / 60)) + ":" + pad(t % 60);
  }
  function rcKey(r, c) { return r + "," + c; }
  function rnd(n) { return Math.floor(Math.random() * n); }
  /** 小程序 rpx → H5：calc(var(--u) * N) */
  function rpx(n) { return "calc(var(--u) * " + n + ")"; }

  function genMath() {
    var type = rnd(3);
    var a, b, text, ans;
    if (type === 0) {
      a = 11 + rnd(89); b = 11 + rnd(89);
      text = a + " + " + b; ans = a + b;
    } else if (type === 1) {
      a = 30 + rnd(70); b = 5 + rnd(a - 10);
      text = a + " − " + b; ans = a - b;
    } else {
      a = 3 + rnd(10); b = 3 + rnd(7);
      text = a + " × " + b; ans = a * b;
    }
    return { text: text, ans: ans };
  }

  /** 每关时限（秒）：随棋盘尺寸增长，最低 60 秒 */
  function timeLimit(n) {
    return Math.max(60, Math.round(20 + n * n * 2.2));
  }

  function toast(msg) {
    var t = document.createElement("div");
    t.className = "toast";
    t.textContent = msg;
    document.body.appendChild(t);
    setTimeout(function () { t.classList.add("fade"); }, 1200);
    setTimeout(function () { t.remove(); }, 1600);
  }

  function showAnim(el, src, isVideo) {
    el.innerHTML = isVideo
      ? '<video class="anim-img" src="' + src + '" autoplay loop muted playsinline></video>'
      : '<img class="anim-img" src="' + src + '" alt="" />';
  }

  /* ---------------- 状态 ---------------- */

  var S = {
    store: null,
    levelId: 0,
    model: null,
    diffName: "",
    modeName: "",
    cats: [],
    marks: {},
    autoMarks: {},
    mistakes: 0,
    hintUsed: false,
    undoStack: [],
    lastTap: null,
    solved: false,
    loading: false,
    remainMs: 0,
    timeLimitMs: 0,
    timer: null,
    hintCell: null,
    feedback: "",
    fbClass: "",
    autoMark: true,
    themeKey: "amber",
    math: null,        // {text, ans}
    hintMath: null,
    winInfo: null,     // {stars, winTime, bestTime, hasNext}
  };

  /* ---------------- 角色与主题 ---------------- */

  function applyTheme(key) {
    S.themeKey = Themes.byKey(key).key;
    page.className = "page theme-" + S.themeKey;
    document.body.className = "theme-" + S.themeKey;
  }

  function applySkin() {
    S.store = Store.load();
    var skin = Skins.byId(S.store.settings.skin);
    document.getElementById("rule-icon").src = skin.icon;
    document.getElementById("p-cat").src = skin.icon;
    document.getElementById("rule-one").textContent = "一只" + skin.name;
    document.getElementById("rule-name").textContent = skin.name;
    return skin;
  }

  /* ---------------- 关卡加载 ---------------- */

  function loadLevel(gid) {
    if (gid < 1) gid = 1;
    if (gid > MAX_LEVEL) gid = MAX_LEVEL;
    stopTimer();
    S.levelId = gid;
    S.loading = true;
    hideModals();
    setFeedback("加载中…", "");

    var loc = Bank.mapGlobal(gid);
    Bank.getLevel(loc.key, loc.pos).then(function (lv) {
      if (S.levelId !== gid) return; // 已切到其它关
      S.model = {
        n: lv.n,
        regions: lv.regions,
        colors: Bank.PALETTE,
        solution: lv.solution,
      };
      S.diffName = DIFF_NAMES[Math.min(4, Math.max(0, (lv.rank || 1) - 1))];
      S.modeName = loc.group.modeName;
      S.solved = false;
      S.loading = false;
      S.timeLimitMs = timeLimit(lv.n) * 1000;

      // 恢复进行中的一局
      var act = S.store.active;
      if (act && act.gid === gid && act.cats && (act.mistakes || 0) < 3 && (act.remain || 0) > 0) {
        S.cats = act.cats.map(function (p) { return [p[0], p[1]]; });
        S.marks = act.marks || {};
        S.mistakes = act.mistakes || 0;
        S.hintUsed = !!act.hintUsed;
        S.remainMs = Math.min(act.remain, S.timeLimitMs);
      } else {
        S.cats = [];
        S.marks = {};
        S.mistakes = 0;
        S.hintUsed = false;
        S.remainMs = S.timeLimitMs;
      }
      S.undoStack = [];
      S.autoMarks = {};
      S.hintCell = null;

      document.title = "啾咪数独 · 第 " + gid + " 关";
      document.getElementById("level-title").textContent = "第 " + gid + " 关";
      document.getElementById("level-sub").textContent =
        S.modeName + " " + lv.n + "×" + lv.n + " · " + S.diffName + "难度";
      S.autoMark = S.store.settings.autoMark !== false;
      refreshToolbar();

      recomputeAuto();
      rebuild();
      setFeedback("", "");
      startTimer();
      saveActive();
    }).catch(function (e) {
      S.loading = false;
      setFeedback("关卡加载失败：" + (e && e.message ? e.message : e), "bad");
    });
  }

  /* ---------------- 渲染 ---------------- */

  // 测量 100rpx 对应像素，兼容桌面 560px 画幅上限与安全区
  var rpxProbe = document.createElement("div");
  rpxProbe.style.cssText = "position:absolute;visibility:hidden;height:0;width:calc(var(--u) * 100);pointer-events:none";
  page.appendChild(rpxProbe);

  // 实测非棋盘区块总高（块高 + 上下 margin，含页面安全区内边距），跨浏览器精确可用
  function hudHeightPx() {
    var sels = [".top-row", ".level-title", ".level-sub", ".hearts", ".rules-card", ".progress-row", ".toolbar"];
    var total = 0;
    for (var i = 0; i < sels.length; i++) {
      var el = page.querySelector(sels[i]);
      if (!el) continue;
      var cs = getComputedStyle(el);
      if (cs.display === "none") continue;
      total += el.getBoundingClientRect().height;
      // 工具栏用 margin-top:auto 吸收剩余空间，其 auto 边距会被计算为已使用的
      // 大像素值，若计入会把棋盘可用高度压小（桌面端尤其明显），故跳过
      if (sels[i] !== ".toolbar") {
        total += (parseFloat(cs.marginTop) || 0) + (parseFloat(cs.marginBottom) || 0);
      }
    }
    var pcs = getComputedStyle(page);
    total += (parseFloat(pcs.paddingTop) || 0) + (parseFloat(pcs.paddingBottom) || 0);
    return total;
  }

  // 棋盘格尺寸缓存：同一网格数 n 只计算一次，此后不再变化
  // （提示为浮动层不占布局，出现/消失也不会引起棋盘尺寸变化）
  var boardSizeCache = null;

  function computeBoardSize(n) {
    // 每格含左右 margin 2，棋盘 padding 共 20：n*(size+4)+20 <= maxBoardRpx
    var uPx = rpxProbe.getBoundingClientRect().width / 100 || (window.innerWidth / 750);
    // 宽度约束：页面内容宽（game 页左右 padding 18rpx，已为描边留量）
    var pcs = getComputedStyle(page);
    var contentWpx = page.clientWidth - (parseFloat(pcs.paddingLeft) || 0) - (parseFloat(pcs.paddingRight) || 0);
    var availWRpx = contentWpx / uPx;
    // 高度约束：视口高 - 实测 HUD 总高（不含浮动提示）- board-wrap 上下 padding(6rpx*2)
    // 再预留浮动横幅伸出工具栏上方的部分，避免棋盘与其叠加
    var fbEl = page.querySelector("#feedback");
    var tbEl = page.querySelector(".toolbar");
    var bannerReserve = 0;
    if (fbEl && tbEl) {
      var fbH = fbEl.getBoundingClientRect().height; // transform 不改变高度，空态即最小高度
      var fbBottomPx = parseFloat(getComputedStyle(fbEl).bottom) || 0;
      var pageRect = page.getBoundingClientRect();
      var bannerTop = pageRect.bottom - fbBottomPx - fbH;
      var gapPx = tbEl.getBoundingClientRect().top - bannerTop;
      bannerReserve = Math.max(0, gapPx) + 30 * uPx; // 6rpx 呼吸空隙 + 字体加载/HUD 微涨余量
    }
    var availHpx = (window.innerHeight || 800) - hudHeightPx() - 12 * uPx - bannerReserve;
    availHpx = Math.max(availHpx, 120);
    var availHRpx = availHpx / uPx;
    // 棋盘以「宽高中较小的可用边」为准铺满，不再使用固定魔数估算
    var maxBoardRpx = Math.min(710, Math.floor(Math.min(availWRpx, availHRpx)));
    return Math.max(28, Math.floor((maxBoardRpx - 20) / n) - 4);
  }

  // 棋盘增量渲染：格子节点与角色 <img> 持久复用，仅关卡/尺寸/角色变化才整盘重建，
  // 避免每次操作重建 innerHTML 导致角色图重新解码出现闪烁或不显示
  var cellEls = [];
  var renderCtx = { model: null, n: 0, size: 0, skin: "" };

  function cellContent(cell, want, skinIcon) {
    if (cell.dataset.content === want) {
      if (want === "cat") {
        var img = cell.querySelector("img.glyph-img");
        if (img && img.getAttribute("src") !== skinIcon) img.setAttribute("src", skinIcon);
      }
      return;
    }
    cell.innerHTML = want === "cat"
      ? '<img class="glyph-img" src="' + skinIcon + '" alt="" />'
      : want === "x" ? '<span class="xmark">×</span>' : "";
    cell.dataset.content = want;
  }

  function rebuild() {
    var m = S.model;
    if (!m) return;
    var n = m.n;
    // 字体就绪晚于关卡加载时，在此做一次性尺寸校正（强制整盘按新尺寸重建）
    if (fontsReady && !fontsCorrected) {
      fontsCorrected = true;
      boardSizeCache = null;
      renderCtx.size = 0;
    }
    if (!boardSizeCache || boardSizeCache.n !== n) {
      boardSizeCache = { n: n, size: computeBoardSize(n) };
    }
    var size = boardSizeCache.size;
    var skinIcon = Skins.byId(Store.load().settings.skin).icon;

    var catSet = {};
    for (var i = 0; i < S.cats.length; i++) {
      catSet[rcKey(S.cats[i][0], S.cats[i][1])] = true;
    }
    var hintKey = S.hintCell ? rcKey(S.hintCell[0], S.hintCell[1]) : null;

    if (renderCtx.model !== m || renderCtx.n !== n || renderCtx.size !== size || renderCtx.skin !== skinIcon) {
      // 整盘重建（新关卡 / 尺寸变化 / 更换角色）
      renderCtx = { model: m, n: n, size: size, skin: skinIcon };
      var pre = new Image(); // 预解码角色图
      pre.src = skinIcon;

      boardEl.style.width = rpx(n * (size + 4) + 20);
      var html = "";
      for (var r = 0; r < n; r++) {
        for (var c = 0; c < n; c++) {
          var key = rcKey(r, c);
          var isCat0 = !!catSet[key];
          var isX0 = !isCat0 && isMarked(key);
          var cls0 = "cell" + (isCat0 ? " is-cat" : "") + (isX0 ? " is-x" : "") + (key === hintKey ? " is-hint" : "");
          var content0 = isCat0 ? "cat" : isX0 ? "x" : "";
          html += '<div class="' + cls0 + '" data-r="' + r + '" data-c="' + c + '" data-content="' + content0 + '"' +
            ' style="width:' + rpx(size) + ";height:" + rpx(size) + ";background:" + m.colors[m.regions[r][c]] +
            ";font-size:" + rpx(Math.floor(size * 0.62)) + ";border-radius:" + rpx(Math.max(6, Math.floor(size * 0.16))) + '">' +
            (isCat0
              ? '<img class="glyph-img" src="' + skinIcon + '" alt="" />'
              : isX0 ? '<span class="xmark">×</span>' : "") +
            "</div>";
        }
      }
      boardEl.innerHTML = html;
      cellEls = [];
      var list = boardEl.querySelectorAll(".cell");
      for (var j = 0; j < list.length; j++) cellEls.push(list[j]);
    } else {
      // 增量更新：只改类名与内容，<img> 节点保持复用
      for (var r2 = 0; r2 < n; r2++) {
        for (var c2 = 0; c2 < n; c2++) {
          var cell = cellEls[r2 * n + c2];
          var key2 = rcKey(r2, c2);
          var isCat = !!catSet[key2];
          var isX = !isCat && isMarked(key2);
          var cls = "cell" + (isCat ? " is-cat" : "") + (isX ? " is-x" : "") + (key2 === hintKey ? " is-hint" : "");
          if (cell.className !== cls) cell.className = cls;
          cellContent(cell, isCat ? "cat" : isX ? "x" : "", skinIcon);
        }
      }
    }

    var hearts = Math.max(0, 3 - S.mistakes);
    var h = "";
    for (var k = 1; k <= 3; k++) h += '<span class="heart ' + (hearts >= k ? "on" : "off") + '">❤</span>';
    document.getElementById("hearts").innerHTML = h;
    document.getElementById("p-count").textContent = S.cats.length + "/" + n;
    document.getElementById("bar-fill").style.width = Math.round((S.cats.length / n) * 100) + "%";
    document.getElementById("hint-badge").style.display = S.hintUsed ? "none" : "flex";
    updateTimeText();
  }

  function refreshToolbar() {
    document.getElementById("btn-auto").classList.toggle("tool-on", S.autoMark);
    document.getElementById("auto-badge").style.display = S.autoMark ? "flex" : "none";
    document.getElementById("hint-badge").style.display = S.hintUsed ? "none" : "flex";
  }

  function updateTimeText() {
    var el = document.getElementById("p-time");
    el.textContent = "⏱ 剩余 " + fmt(S.remainMs);
    el.classList.toggle("red", S.remainMs <= 30000);
  }

  function setFeedback(text, kind) {
    var el = document.getElementById("feedback");
    S.feedback = text || "";
    S.fbClass = kind || "";
    el.textContent = S.feedback;
    el.className = "feedback " + S.fbClass + (S.feedback ? " has-bg on" : "");
  }

  /* ---------------- 倒计时 ---------------- */

  function startTimer() {
    stopTimer();
    updateTimeText();
    S.timer = setInterval(function () {
      S.remainMs -= 1000;
      if (S.remainMs <= 0) {
        S.remainMs = 0;
        updateTimeText();
        onTimeUp();
        return;
      }
      updateTimeText();
    }, 1000);
  }

  function stopTimer() {
    if (S.timer) {
      clearInterval(S.timer);
      S.timer = null;
    }
  }

  function onTimeUp() {
    if (S.solved || isFailShown()) return;
    stopTimer();
    openFail("时间到！");
  }

  /* ---------------- 交互 ---------------- */

  function cellFromEvent(e) {
    var cell = e.target.closest ? e.target.closest(".cell") : null;
    if (!cell) return null;
    return { r: Number(cell.dataset.r), c: Number(cell.dataset.c) };
  }

  function onCellTap(e) {
    if (S.loading || S.solved) return;
    var pos = cellFromEvent(e);
    if (!pos) return;
    var now = Date.now();

    if (S.lastTap && S.lastTap.r === pos.r && S.lastTap.c === pos.c && now - S.lastTap.t < DOUBLE_TAP_MS) {
      S.lastTap = null;
      placeCat(pos.r, pos.c);
    } else {
      S.lastTap = { r: pos.r, c: pos.c, t: now };
      toggleMark(pos.r, pos.c);
    }
  }

  function onCellLong(e) {
    if (S.loading || S.solved) return;
    var pos = cellFromEvent(e);
    if (!pos) return;
    e.preventDefault();
    S.lastTap = null;
    placeCat(pos.r, pos.c);
  }

  // 长按：touchstart/touchend 计时（移动端）
  var lpTimer = null;
  var lpFired = false;
  boardEl.addEventListener("touchstart", function (e) {
    if (e.touches.length !== 1) return;
    var pos = cellFromEvent(e);
    if (!pos) return;
    lpFired = false;
    lpTimer = setTimeout(function () {
      lpFired = true;
      S.lastTap = null;
      placeCat(pos.r, pos.c);
    }, LONG_PRESS_MS);
  }, { passive: true });
  boardEl.addEventListener("touchmove", function () {
    if (lpTimer) { clearTimeout(lpTimer); lpTimer = null; }
  }, { passive: true });
  boardEl.addEventListener("touchend", function (e) {
    if (lpTimer) { clearTimeout(lpTimer); lpTimer = null; }
    if (lpFired) {
      e.preventDefault(); // 长按已放角色，吞掉随后的 click
      e.stopImmediatePropagation();
    }
  });

  boardEl.addEventListener("click", onCellTap);
  boardEl.addEventListener("contextmenu", function (e) {
    e.preventDefault();
    onCellLong(e);
  });

  function toggleMark(r, c) {
    var key = rcKey(r, c);
    var isCat = S.cats.some(function (p) { return p[0] === r && p[1] === c; });
    if (isCat) {
      setFeedback("这格已经有猫了", "info");
      return;
    }
    var wasMarked = isMarked(key);
    var hadOverride = Object.prototype.hasOwnProperty.call(S.marks, key);
    S.undoStack.push({
      type: "mark", r: r, c: c,
      was: wasMarked, hadOverride: hadOverride, prev: S.marks[key],
    });
    S.marks[key] = !wasMarked;
    rebuild();
    saveActive();
  }

  /** 该格是否是本关标准答案里有角色的位置 */
  function isAnswerCell(r, c) {
    var sol = (S.model && S.model.solution) || [];
    for (var i = 0; i < sol.length; i++) {
      if (sol[i][0] === r && sol[i][1] === c) return true;
    }
    return false;
  }

  /**
   * 双击放角色：
   *  - 格子上有角色（属于标准答案）→ 放上，不扣血；再次双击移走也不扣血
   *  - 格子上没有角色 → 扣 1 颗生命（扣血的唯一规则），不放置
   *  单击只标 ×，永远不扣血
   */
  function placeCat(r, c) {
    var m = S.model;
    var key = rcKey(r, c);
    var idx = -1;
    for (var i = 0; i < S.cats.length; i++) {
      if (S.cats[i][0] === r && S.cats[i][1] === c) { idx = i; break; }
    }
    if (idx >= 0) {
      S.undoStack.push({ type: "cat-remove", index: idx, cell: [r, c] });
      S.cats.splice(idx, 1);
      delete S.marks[key];
      recomputeAuto();
      rebuild();
      saveActive();
      setFeedback("已移走该角色，再双击可放回", "info");
      return;
    }

    if (!isAnswerCell(r, c)) {
      S.mistakes++;
      setFeedback("✗ 这里不是角色的位置，扣 1 颗生命（剩 " + Math.max(0, 3 - S.mistakes) + " 颗）", "bad");
      if (S.mistakes >= 3) {
        rebuild();
        saveActive();
        openFail("爱心用完了");
        return;
      }
      rebuild();
      saveActive();
      return;
    }

    S.undoStack.push({ type: "cat-add", r: r, c: c });
    S.cats.push([r, c]);
    delete S.marks[key];
    setFeedback("✓ 放对了！", "ok");
    recomputeAuto();
    rebuild();
    saveActive();
    if (S.cats.length === m.n) onWin();
  }

  /**
   * 自动排除：每只已确认的猫，把「所在行」「所在列」「周围一圈 8 格」标为 ×。
   * S.marks 是手动覆盖（true=手动标 ×，false=手动取消 ×），优先级更高。
   */
  function recomputeAuto() {
    if (!S.autoMark || !S.model) {
      S.autoMarks = {};
      return;
    }
    var n = S.model.n;
    var auto = {};
    for (var i = 0; i < S.cats.length; i++) {
      var r = S.cats[i][0];
      var c = S.cats[i][1];
      for (var x = 0; x < n; x++) {
        if (x !== c) auto[r + "," + x] = true;
      }
      for (var y = 0; y < n; y++) {
        if (y !== r) auto[y + "," + c] = true;
      }
      for (var dr = -1; dr <= 1; dr++) {
        for (var dc = -1; dc <= 1; dc++) {
          if (dr === 0 && dc === 0) continue;
          var nr = r + dr;
          var nc = c + dc;
          if (nr < 0 || nc < 0 || nr >= n || nc >= n) continue;
          auto[nr + "," + nc] = true;
        }
      }
    }
    S.autoMarks = auto;
  }

  /** 该格当前是否显示 ×（手动覆盖优先） */
  function isMarked(key) {
    if (Object.prototype.hasOwnProperty.call(S.marks, key)) return !!S.marks[key];
    return !!S.autoMarks[key];
  }

  /* ---------------- 工具栏 ---------------- */

  document.getElementById("btn-undo").addEventListener("click", function () {
    if (S.loading || S.solved) return;
    var last = S.undoStack.pop();
    if (!last) {
      setFeedback("没有可撤回的操作了", "info");
      return;
    }
    if (last.type === "mark") {
      var key = rcKey(last.r, last.c);
      if (last.hadOverride) S.marks[key] = last.prev;
      else delete S.marks[key];
    } else if (last.type === "cat-add") {
      var keep = [];
      for (var i = 0; i < S.cats.length; i++) {
        if (!(S.cats[i][0] === last.r && S.cats[i][1] === last.c)) keep.push(S.cats[i]);
      }
      S.cats = keep;
      delete S.marks[rcKey(last.r, last.c)];
    } else if (last.type === "cat-remove") {
      S.cats.splice(last.index, 0, last.cell);
    }
    recomputeAuto();
    setFeedback("已撤回一步", "info");
    rebuild();
    saveActive();
  });

  /** 提示：直接放上一只标准答案里的角色（提示用完后答题换提示） */
  function onHint() {
    if (S.loading || S.solved) return;
    if (S.hintUsed) {
      openHintMath();
      return;
    }
    var sol = (S.model && S.model.solution) || [];
    var picked = null;
    for (var i = 0; i < sol.length; i++) {
      var r = sol[i][0];
      var c = sol[i][1];
      var has = S.cats.some(function (p) { return p[0] === r && p[1] === c; });
      if (!has) { picked = [r, c]; break; }
    }
    if (!picked) {
      setFeedback("所有角色都已经放上啦", "info");
      return;
    }
    S.hintUsed = true;
    S.hintCell = [picked[0], picked[1]];
    S.undoStack.push({ type: "cat-add", r: picked[0], c: picked[1] });
    S.cats.push([picked[0], picked[1]]);
    delete S.marks[rcKey(picked[0], picked[1])];
    setFeedback("💡 已为你放上一只角色", "info");
    recomputeAuto();
    rebuild();
    saveActive();
    if (S.cats.length === S.model.n) {
      onWin();
      return;
    }
    setTimeout(function () {
      if (S.hintCell && S.hintCell[0] === picked[0] && S.hintCell[1] === picked[1]) {
        S.hintCell = null;
        rebuild();
      }
    }, 3000);
  }
  document.getElementById("btn-hint").addEventListener("click", onHint);

  function openHintMath() {
    S.hintMath = genMath();
    document.getElementById("hint-math-q").textContent = S.hintMath.text + " = ?";
    document.getElementById("hint-math-input").value = "";
    document.getElementById("hint-math-mask").style.display = "flex";
    document.getElementById("btn-submit-hint-math").focus();
  }

  document.getElementById("btn-submit-hint-math").addEventListener("click", function () {
    var v = Number(document.getElementById("hint-math-input").value);
    if (!v && v !== 0) {
      toast("请输入答案");
      return;
    }
    if (v !== S.hintMath.ans) {
      S.hintMath = genMath();
      document.getElementById("hint-math-q").textContent = S.hintMath.text + " = ?";
      document.getElementById("hint-math-input").value = "";
      setFeedback("✗ 答案不对，换一题", "bad");
      return;
    }
    document.getElementById("hint-math-mask").style.display = "none";
    S.hintUsed = false; // 恢复一次提示额度
    setFeedback("✓ 答对了！获得 1 次提示", "ok");
    onHint();
  });

  document.getElementById("btn-hint-math-close").addEventListener("click", function () {
    document.getElementById("hint-math-mask").style.display = "none";
    document.getElementById("btn-hint").focus();
  });

  document.getElementById("hint-math-mask").addEventListener("click", function (e) {
    if (e.target === this) {
      this.style.display = "none";
      document.getElementById("btn-hint").focus();
    }
  });

  document.getElementById("btn-auto").addEventListener("click", function () {
    S.autoMark = !S.autoMark;
    S.store.settings.autoMark = S.autoMark;
    Store.save(S.store);
    refreshToolbar();
    recomputeAuto();
    rebuild();
    setFeedback(S.autoMark ? "已开启自动排除" : "已关闭自动排除", "info");
  });

  document.getElementById("btn-restart").addEventListener("click", function () {
    if (S.loading) return;
    S.store.active = null;
    Store.save(S.store);
    loadLevel(S.levelId);
    setFeedback("本关已重开", "info");
  });

  /* ---------------- 胜负 ---------------- */

  function starsFor() {
    if (S.mistakes === 0 && !S.hintUsed) return 3;
    if (S.mistakes === 0 || !S.hintUsed) return 2;
    return 1;
  }

  function onWin() {
    S.solved = true;
    stopTimer();
    var stars = starsFor();
    var gid = S.levelId;
    var key = "g" + gid;

    S.store.streak = (S.store.streak || 0) + 1;
    if (gid + 1 <= MAX_LEVEL && S.store.unlocked < gid + 1) {
      S.store.unlocked = gid + 1;
    }
    S.store.current = Math.min(gid + 1, MAX_LEVEL);
    if (!S.store.stars[key] || S.store.stars[key] < stars) {
      S.store.stars[key] = stars;
    }
    var secs = Math.floor((S.timeLimitMs - S.remainMs) / 1000);
    if (!S.store.best[key] || S.store.best[key] > secs) {
      S.store.best[key] = secs;
    }
    S.store.active = null;
    Store.save(S.store);

    var bestSecs = S.store.best[key];
    S.winInfo = {
      stars: stars,
      winTime: fmt(S.timeLimitMs - S.remainMs),
      bestTime: bestSecs ? fmt(bestSecs * 1000) : "",
      hasNext: gid < MAX_LEVEL,
    };
    showWinModal();
  }

  function showWinModal() {
    var w = S.winInfo;
    var skin = Skins.byId(Store.load().settings.skin);
    showAnim(document.getElementById("win-anim"), skin.pass, skin.passIsVideo);
    var starsHtml = "";
    for (var k = 1; k <= 3; k++) starsHtml += '<span class="star ' + (w.stars >= k ? "on" : "") + '">★</span>';
    document.getElementById("win-stars").innerHTML = starsHtml;
    document.getElementById("win-info").innerHTML =
      "用时 <span class='hl'>" + w.winTime + "</span>" +
      (w.bestTime ? "　最佳 <span class='hl'>" + w.bestTime + "</span>" : "");
    document.getElementById("btn-next").style.display = w.hasNext ? "block" : "none";
    document.getElementById("btn-next").textContent = w.hasNext ? "下一关 ▶" : "已通关全部 27237 关 · 回主界面 🎉";
    document.getElementById("win-mask").style.display = "flex";
    document.getElementById(w.hasNext ? "btn-next" : "btn-stay").focus();
  }

  document.getElementById("btn-next").addEventListener("click", function () {
    document.getElementById("win-mask").style.display = "none";
    loadLevel(S.levelId + 1);
  });

  document.getElementById("btn-stay").addEventListener("click", function () {
    document.getElementById("win-mask").style.display = "none";
    S.store.active = null;
    Store.save(S.store);
    loadLevel(S.levelId);
  });

  /* ---------------- 失败 → 数学算式继续本关 ---------------- */

  function openFail(reason) {
    stopTimer();
    S.store.streak = 0;
    Store.save(S.store);
    S.math = genMath();
    var skin = Skins.byId(Store.load().settings.skin);
    showAnim(document.getElementById("fail-anim"), skin.fail, skin.failIsVideo);
    document.getElementById("fail-reason").textContent = reason;
    document.getElementById("math-q").textContent = S.math.text + " = ?";
    document.getElementById("math-input").value = "";
    document.getElementById("fail-mask").style.display = "flex";
    // 聚焦按钮而非输入框，避免移动端自动弹起软键盘
    document.getElementById("btn-submit-math").focus();
  }

  function isFailShown() {
    return document.getElementById("fail-mask").style.display === "flex";
  }

  document.getElementById("btn-submit-math").addEventListener("click", submitMath);
  document.getElementById("math-input").addEventListener("keydown", function (e) {
    if (e.key === "Enter") submitMath();
  });

  function submitMath() {
    var raw = document.getElementById("math-input").value;
    var v = Number(raw);
    if (raw === "" || isNaN(v)) {
      toast("请先填写答案");
      return;
    }
    if (v === S.math.ans) {
      // 答对算式：继续当前这一关（不跳下一关）
      var gid = S.levelId;
      document.getElementById("fail-mask").style.display = "none";
      toast("答对了！继续第 " + gid + " 关");
      resumeLevel();
    } else {
      S.math = genMath();
      document.getElementById("math-q").textContent = S.math.text + " = ?";
      document.getElementById("math-input").value = "";
      toast("答错了，换一道再试");
    }
  }

  /** 继续当前关：保留已放的猫，重置失误与计时 */
  function resumeLevel() {
    stopTimer();
    S.mistakes = 0;
    S.remainMs = S.timeLimitMs;
    S.solved = false;
    recomputeAuto();
    rebuild();
    startTimer();
    saveActive();
    setFeedback("继续挑战第 " + S.levelId + " 关", "info");
  }

  document.getElementById("btn-giveup").addEventListener("click", function () {
    S.store.active = null;
    Store.save(S.store);
    stopTimer();
    location.href = "index.html";
  });

  /* ---------------- 弹窗 ---------------- */

  function hideModals() {
    ["win-mask", "fail-mask", "hint-math-mask"].forEach(function (id) {
      document.getElementById(id).style.display = "none";
    });
  }

  function goHome() {
    saveActive();
    location.href = "index.html";
  }
  document.getElementById("btn-home1").addEventListener("click", goHome);

  document.getElementById("btn-back-home").addEventListener("click", goHome);

  document.getElementById("btn-gear").addEventListener("click", function () {
    saveActive();
    SkinThemeModal.open({
      onChange: function (d) {
        if (d.theme) applyTheme(d.theme.key);
        applySkin();
        rebuild();
      },
      onClose: function () {
        applySkin();
        rebuild();
      },
    });
  });

  /* ---------------- 存档 ---------------- */

  function saveActive() {
    if (S.solved || !S.model || S.loading) return;
    S.store.active = {
      gid: S.levelId,
      cats: S.cats,
      marks: S.marks,
      mistakes: S.mistakes,
      hintUsed: S.hintUsed,
      remain: S.remainMs,
    };
    Store.save(S.store);
  }

  /* ---------------- 启动 ---------------- */

  S.store = Store.load();
  applyTheme(S.store.settings.theme || "amber");
  applySkin();
  refreshToolbar();
  var want = S.store.current || 1;
  loadLevel(want);

  /* 视口变化时重算棋盘。忽略「仅高度变化」：手机软键盘弹出/收起只改 innerHeight，
     若跟随重算会导致棋盘先缩小、键盘收起后又恢复。宽度变化或旋转才重建。 */
  var lastW = window.innerWidth;
  var resizeTimer = null;
  window.addEventListener("orientationchange", function () {
    lastW = -1; // 旋转后强制下次 resize 重算
  });
  window.addEventListener("resize", function () {
    var w = window.innerWidth;
    if (Math.abs(w - lastW) <= 1) return; // 仅高度变化：多半是软键盘，不重算
    if (resizeTimer) clearTimeout(resizeTimer);
    resizeTimer = setTimeout(function () {
      lastW = window.innerWidth;
      boardSizeCache = null; // 仅宽度/旋转变化才允许重算棋盘尺寸
      if (S.model) rebuild();
    }, 120);
  });

  /* 字体（含 emoji 回退字体）就绪会使 HUD 文字/图标块高度微涨。
     就绪后做一次性尺寸校正：若关卡已加载立即重算，否则挂标记、
     在下一次 rebuild 时先行校正（发生在玩家操作前，棋盘此后仍锁定不变） */
  var fontsReady = false;
  var fontsCorrected = false;
  if (document.fonts && document.fonts.ready && document.fonts.ready.then) {
    document.fonts.ready.then(function () {
      fontsReady = true;
      if (S.model && !fontsCorrected) {
        fontsCorrected = true;
        boardSizeCache = null;
        renderCtx.size = 0;
        rebuild();
      }
    });
  }

  /* 键盘导航：div[role=button] 支持 Enter/Space，Esc 关闭算式换提示弹窗 */
  document.addEventListener("keydown", function (e) {
    var hm = document.getElementById("hint-math-mask");
    if (e.key === "Escape" && hm.style.display === "flex") {
      hm.style.display = "none";
      document.getElementById("btn-hint").focus();
      return;
    }
    if ((e.key === "Enter" || e.key === " ") && e.target && e.target.getAttribute("role") === "button") {
      e.preventDefault();
      e.target.click();
    }
  });

  // 回到本页时刷新主题 / 角色 / 当前进度（从主页改完设置回来）
  window.addEventListener("pageshow", function (e) {
    if (e.persisted) {
      S.store = Store.load();
      applyTheme(S.store.settings.theme || "amber");
      applySkin();
      if ((S.store.current || 1) !== S.levelId) loadLevel(S.store.current || 1);
    }
  });
})();
