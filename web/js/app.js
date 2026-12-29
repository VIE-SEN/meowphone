/*!
 * Meowdoku 本地版 —— 游戏流程 + 解题器
 */
(function () {
  "use strict";

  var STORE_KEY = "meowdoku.local.v2";
  var DIFF_NAME = { easy: "简单", medium: "中等", hard: "困难" };

  var el = {
    views: document.querySelectorAll(".view"),
    tabs: document.querySelectorAll(".tab"),

    bankSeg: document.getElementById("bank-seg"),
    diffSeg: document.getElementById("diff-seg"),
    groupWrap: document.getElementById("group-wrap"),
    groupSelect: document.getElementById("group-select"),
    bankNote: document.getElementById("bank-note"),
    levelGrid: document.getElementById("level-grid"),
    levelNote: document.getElementById("level-note"),
    levelJump: document.getElementById("level-jump"),

    boardTitle: document.getElementById("board-title"),
    boardSub: document.getElementById("board-sub"),
    board: document.getElementById("board"),
    statTime: document.getElementById("stat-time"),
    statCats: document.getElementById("stat-cats"),
    statHearts: document.getElementById("stat-hearts"),
    statStars: document.getElementById("stat-stars"),

    btnUndo: document.getElementById("btn-undo"),
    btnHint: document.getElementById("btn-hint"),
    btnRestart: document.getElementById("btn-restart"),
    btnSolve: document.getElementById("btn-solve"),
    badgeHint: document.getElementById("badge-hint"),
    toggleAutoMark: document.getElementById("toggle-automark"),
    feedback: document.getElementById("feedback"),
    stepsList: document.getElementById("steps-list"),
    stepsCount: document.getElementById("steps-count"),

    solverSource: document.getElementById("solver-source"),
    solverGroup: document.getElementById("solver-group"),
    solverGroupField: document.getElementById("solver-group-field"),
    solverDiff: document.getElementById("solver-diff"),
    solverLevel: document.getElementById("solver-level"),
    solverDiffField: document.getElementById("solver-diff-field"),
    solverLevelField: document.getElementById("solver-level-field"),
    solverJsonField: document.getElementById("solver-json-field"),
    solverJson: document.getElementById("solver-json"),
    btnSolverRun: document.getElementById("btn-solver-run"),
    btnSolverSample: document.getElementById("btn-solver-sample"),
    solverResult: document.getElementById("solver-result"),
  };

  /* ---------------- 持久化状态 ---------------- */

  var store = {
    progress: {},   // key -> {stars, bestTime}
    settings: { autoMark: true },
    active: null,
  };

  function loadStore() {
    try {
      var raw = localStorage.getItem(STORE_KEY);
      if (!raw) return;
      var data = JSON.parse(raw);
      if (data.progress) store.progress = data.progress;
      if (data.settings) store.settings.autoMark = data.settings.autoMark !== false;
      if (data.active) store.active = data.active;
    } catch (e) {
      console.warn("存档读取失败", e);
    }
  }

  function saveStore() {
    try {
      localStorage.setItem(STORE_KEY, JSON.stringify(store));
    } catch (e) {
      /* 隐私模式下忽略 */
    }
  }

  /* ---------------- 游戏状态 ---------------- */

  var ui = {
    bank: "apk",
    group: null,        // 当前题库内的分组 key
    level: 1,
    model: null,
    cats: [],
    marks: {},
    hintUsed: false,
    mistakes: 0,
    elapsed: 0,
    timer: null,
    undoStack: [],
    listCache: null,
  };

  function fmtTime(ms) {
    var s = Math.floor(ms / 1000);
    var m = Math.floor(s / 60);
    return String(m).padStart(2, "0") + ":" + String(s % 60).padStart(2, "0");
  }

  function starsFor(mistakes, hintUsed) {
    if (mistakes === 0 && !hintUsed) return 3;
    if (mistakes === 0 || !hintUsed) return 2;
    return 1;
  }

  function starText(n) {
    return "★★★".slice(0, n) + "☆☆☆".slice(0, 3 - n);
  }

  function isUnlocked(level) {
    if (ui.bank === "guide" || ui.bank === "apk") return true; // 全开放
    if (level === 1) return true;
    var prev = store.progress[ui.bank + ":" + ui.group + ":" + (level - 1)];
    return !!(prev && prev.stars > 0);
  }

  /* ---------------- 分组 ---------------- */

  function groupOptions() {
    if (ui.bank === "apk") {
      return Bank.apkGroups().map(function (g) {
        return { key: g.key, label: g.modeName + " · " + g.n + "×" + g.n + "（" + g.count + " 关）" };
      });
    }
    if (ui.bank === "generated") {
      return ["easy", "medium", "hard"].map(function (d) {
        var n = Bank.listFor("generated", d).length;
        return { key: d, label: DIFF_NAME[d] + "（" + n + " 关）" };
      });
    }
    return [{ key: "guide", label: "全部 500 关" }];
  }

  function renderGroupSelect() {
    var opts = groupOptions();
    el.groupSelect.innerHTML = opts.map(function (o) {
      return '<option value="' + o.key + '"' + (o.key === ui.group ? " selected" : "") + ">" + o.label + "</option>";
    }).join("");
    // 在线版用难度选择器，攻略版只有一组，只有官方题库需要下拉分组
    el.groupSelect.hidden = ui.bank !== "apk";
    el.diffSeg.style.display = ui.bank === "generated" ? "" : "none";
  }

  function currentList() {
    if (ui.bank === "apk") {
      var rows = Bank.BANKS.apk.shards[ui.group];
      return rows || null;
    }
    if (ui.bank === "guide") return Bank.listFor("guide", "guide");
    return Bank.listFor("generated", ui.group);
  }

  function listLength() {
    var l = currentList();
    return l ? l.length : 0;
  }

  /* ---------------- 关卡加载 ---------------- */

  function loadLevel(bank, group, level, opts) {
    var raw = Bank.getLevel(bank, group, level);
    if (!raw) return false;
    ui.bank = bank;
    ui.group = group;
    ui.level = level;
    ui.model = Bank.normalize(raw, bank);
    ui.cats = ui.model.givens.map(function (p) { return p.slice(); });
    ui.marks = {};
    ui.hintUsed = false;
    ui.mistakes = 0;
    ui.elapsed = 0;
    ui.undoStack = [];
    startTimer();
    renderAll();
    if (!opts || !opts.silent) saveActive();
    return true;
  }

  function saveActive() {
    store.active = {
      bank: ui.bank,
      group: ui.group,
      level: ui.level,
      cats: ui.cats,
      marks: ui.marks,
      hintUsed: ui.hintUsed,
      mistakes: ui.mistakes,
      elapsed: ui.elapsed,
    };
    saveStore();
  }

  function restoreActive() {
    var a = store.active;
    if (!a) return false;
    if (a.bank === "apk") {
      Bank.loadApkShard(a.group).then(function () {
        applyActive(a);
      }).catch(function () {
        loadLevel("apk", Bank.apkGroups()[0].key, 1, { silent: true });
      });
      return true;
    }
    return applyActive(a);
  }

  // 载入关卡后把存档中的落子状态覆盖回去
  function applyActive(a) {
    if (!loadLevel(a.bank, a.group, a.level, { silent: true })) return false;
    ui.cats = (a.cats || []).map(function (p) { return [p[0], p[1]]; });
    ui.marks = a.marks || {};
    ui.hintUsed = !!a.hintUsed;
    ui.mistakes = a.mistakes || 0;
    ui.elapsed = a.elapsed || 0;
    ui.undoStack = [];
    renderAll();
    return true;
  }

  function startTimer() {
    if (ui.timer) clearInterval(ui.timer);
    ui.timer = setInterval(function () {
      if (document.hidden) return;
      ui.elapsed += 1000;
      el.statTime.textContent = fmtTime(ui.elapsed);
    }, 1000);
  }

  /* ---------------- 渲染 ---------------- */

  function renderAll() {
    renderHeader();
    renderLevelGrid();
    renderBoard();
    renderStats();
    renderSteps();
  }

  function renderHeader() {
    var m = ui.model;
    if (!m) return;
    var title;
    if (m.bank === "apk") {
      var g = Bank.apkGroup(ui.group);
      title = "官方 · " + (g ? g.modeName : "") + " " + m.n + "×" + m.n + " · 第 " + m.level + " 关";
    } else if (m.bank === "guide") {
      title = "攻略 · 第 " + m.level + " 关";
    } else {
      title = DIFF_NAME[m.difficulty] + " · 第 " + m.level + " 关";
    }
    el.boardTitle.textContent = title;
    el.boardSub.textContent = m.sizeText + " · 唯一解 · " + m.colors.length + " 个颜色区域";

    if (m.bank === "apk") {
      el.bankNote.textContent = "从安装包解密提取的官方题库，共 27237 关，按「模式 + 尺寸」分 30 组，全部开放。";
    } else if (m.bank === "generated") {
      el.bankNote.textContent = "与 meowdokuguide.org 在线版使用同一套种子生成器生成，关卡完全一致。";
    } else {
      el.bankNote.textContent = "抓取自 meowdokuguide.org 关卡图解页，盘面区域与标准答案逐格还原。";
    }
  }

  function renderLevelGrid() {
    var list = currentList();
    if (!list) {
      el.levelGrid.innerHTML = '<p class="muted">正在加载关卡…</p>';
      el.levelNote.textContent = "";
      return;
    }
    var html = "";
    var max = list.length;
    // 关卡过多时只渲染前 3000 个，其余用跳号输入
    var renderCap = Math.min(max, 3000);
    for (var i = 0; i < renderCap; i++) {
      var order = i + 1;
      var key = ui.bank + ":" + ui.group + ":" + order;
      var prog = store.progress[key];
      var unlocked = isUnlocked(order);
      var cls = "level-cell";
      if (order === ui.level) cls += " is-current";
      if (prog && prog.stars > 0) cls += " is-done";
      if (!unlocked) cls += " is-locked";
      var mini = prog && prog.stars > 0 ? "★".repeat(prog.stars) : "";
      html += '<button class="' + cls + '" data-level="' + order + '"' + (unlocked ? "" : " disabled") + ">" +
        "<span>" + order + "</span><span class='stars-mini'>" + mini + "</span></button>";
    }
    el.levelGrid.innerHTML = html;
    el.levelNote.textContent = max > renderCap
      ? "共 " + max + " 关，已显示前 " + renderCap + " 关，可用上方输入框跳转到其它关卡。"
      : "共 " + max + " 关。";

    Array.prototype.forEach.call(el.levelGrid.querySelectorAll(".level-cell"), function (btn) {
      btn.addEventListener("click", function () {
        var lvl = Number(btn.dataset.level);
        if (!isUnlocked(lvl)) {
          setFeedback("这一关还没解锁，先通过上一关。", "bad");
          return;
        }
        loadLevel(ui.bank, ui.group, lvl);
      });
    });
  }

  function renderBoard() {
    var m = ui.model;
    if (!m) return;
    var n = m.n;
    el.board.style.gridTemplateColumns = "repeat(" + n + ", auto)";
    var catSet = {};
    ui.cats.forEach(function (p) { catSet[p[0] + "," + p[1]] = true; });

    var html = "";
    for (var r = 0; r < n; r++) {
      for (var c = 0; c < n; c++) {
        var cls = "cell";
        if (catSet[r + "," + c]) cls += " is-cat";
        else if (ui.marks[r + "," + c]) cls += " is-x";
        var bg = m.colors[m.regions[r][c]];
        html += '<div class="' + cls + '" style="background-color:' + bg + '" data-r="' + r + '" data-c="' + c + '"></div>';
      }
    }
    el.board.innerHTML = html;

    Array.prototype.forEach.call(el.board.querySelectorAll(".cell"), function (cell) {
      var r = Number(cell.dataset.r);
      var c = Number(cell.dataset.c);
      cell.addEventListener("click", function () { onMark(r, c); });
      cell.addEventListener("dblclick", function (ev) { ev.preventDefault(); onPlace(r, c); });
      cell.addEventListener("contextmenu", function (ev) { ev.preventDefault(); onPlace(r, c); });
    });
  }

  function renderStats() {
    var m = ui.model;
    if (!m) return;
    el.statTime.textContent = fmtTime(ui.elapsed);
    el.statCats.textContent = ui.cats.length + "/" + m.n;
    el.statHearts.textContent = String(Math.max(0, m.hearts - ui.mistakes));
    el.statStars.textContent = starText(starsFor(ui.mistakes, ui.hintUsed));
    el.badgeHint.textContent = ui.hintUsed ? "0" : String(m.hints);
    el.btnHint.disabled = ui.hintUsed;
  }

  var deduceCache = {}; // key -> deduce result

  function renderSteps() {
    var m = ui.model;
    if (!m) return;
    var ck = m.key;
    var d = deduceCache[ck];
    if (!d) {
      d = MeowSolver.deduce(m.regions, m.n, { givens: m.givens });
      // 缓存只保留最近 12 关，避免长期游玩撑爆内存
      var keys = Object.keys(deduceCache);
      if (keys.length > 12) delete deduceCache[keys[0]];
      deduceCache[ck] = d;
    }
    var lines = [];
    lines.push({ type: "text", text: "起始线索：每行、每列与每个颜色区域各一只猫，且猫之间（含斜角）互不相邻。" });
    d.steps.forEach(function (s) {
      var where = s.cells.map(function (p) { return "R" + (p[0] + 1) + "C" + (p[1] + 1); }).join("、");
      if (s.type === "place" || s.type === "given") {
        lines.push({ type: "place", text: where + "：<b>放置猫咪</b> —— " + s.reason });
      } else {
        lines.push({ type: "elim", text: where + "：<b>排除</b> —— " + s.reason });
      }
    });
    if (d.contradiction) {
      lines.push({ type: "elim", text: "推理出现矛盾，请检查盘面输入。" });
    } else if (d.solved) {
      lines.push({ type: "place", text: "全部 " + m.n + " 只猫已推出，推理完成。" });
    } else {
      lines.push({ type: "elim", text: "推理到此为止，还需 " + (m.n - d.cats.length) + " 步。" });
    }
    el.stepsCount.textContent = lines.length - 1 + " 步";
    el.stepsList.innerHTML = lines.map(function (l) {
      var cls = l.type === "place" ? "step-place" : "step-elim";
      return '<li class="' + cls + '">' + l.text + "</li>";
    }).join("");
  }

  function setFeedback(text, kind) {
    el.feedback.textContent = text;
    el.feedback.className = "feedback" + (kind ? " " + kind : "");
  }

  /* ---------------- 交互 ---------------- */

  function onMark(r, c) {
    var m = ui.model;
    if (!m) return;
    var key = r + "," + c;
    var catSet = {};
    ui.cats.forEach(function (p) { catSet[p[0] + "," + p[1]] = true; });
    if (catSet[key]) {
      setFeedback("这格已经有猫了。", "info");
      return;
    }
    ui.undoStack.push({ type: "mark", r: r, c: c, was: !!ui.marks[key] });
    if (ui.marks[key]) delete ui.marks[key];
    else ui.marks[key] = true;
    renderBoard();
    saveActive();
  }

  function onPlace(r, c) {
    var m = ui.model;
    if (!m) return;
    var key = r + "," + c;
    var existing = ui.cats.findIndex(function (p) { return p[0] === r && p[1] === c; });
    if (existing >= 0) {
      ui.undoStack.push({ type: "cat-remove", index: existing });
      ui.cats.splice(existing, 1);
      renderBoard();
      renderStats();
      saveActive();
      return;
    }
    var check = MeowSolver.validatePlacement(m.regions, m.n, ui.cats, [r, c]);
    if (!check.ok) {
      ui.mistakes++;
      setFeedback("✗ " + check.reason + "（第 " + ui.mistakes + " 次放错）", "bad");
      if (ui.mistakes >= m.hearts) {
        setFeedback("💔 生命用尽，本关重新开始。", "bad");
        ui.mistakes = 0;
        loadLevel(ui.bank, ui.group, ui.level);
        return;
      }
      renderStats();
      saveActive();
      return;
    }
    ui.undoStack.push({ type: "cat-add", r: r, c: c });
    ui.cats.push([r, c]);
    setFeedback("✓ 放对了！", "ok");
    if (store.settings.autoMark) autoMark();
    renderBoard();
    renderStats();
    saveActive();
    checkWin();
  }

  function autoMark() {
    var m = ui.model;
    var catSet = {};
    ui.cats.forEach(function (p) { catSet[p[0] + "," + p[1]] = true; });
    var blocked = {};
    ui.cats.forEach(function (p) {
      MeowSolver.neighbours(p[0], p[1], m.n).forEach(function (q) { blocked[q[0] + "," + q[1]] = true; });
    });
    var usedRow = {}, usedCol = {}, usedReg = {};
    ui.cats.forEach(function (p) {
      usedRow[p[0]] = true;
      usedCol[p[1]] = true;
      usedReg[m.regions[p[0]][p[1]]] = true;
    });
    for (var r = 0; r < m.n; r++) {
      for (var c = 0; c < m.n; c++) {
        var key = r + "," + c;
        if (catSet[key] || blocked[key]) continue;
        if (usedRow[r] || usedCol[c] || usedReg[m.regions[r][c]]) {
          ui.marks[key] = true;
        }
      }
    }
  }

  function checkWin() {
    var m = ui.model;
    if (ui.cats.length !== m.n) return;
    var res = MeowSolver.countSolutions(m.regions, m.n, { limit: 2, givens: m.givens });
    if (res.count !== 1) return;
    var stars = starsFor(ui.mistakes, ui.hintUsed);
    var key = ui.bank + ":" + ui.group + ":" + ui.level;
    var prog = store.progress[key] || { stars: 0, bestTime: 0 };
    store.progress[key] = {
      stars: Math.max(prog.stars, stars),
      bestTime: prog.bestTime > 0 ? Math.min(prog.bestTime, ui.elapsed) : ui.elapsed,
    };
    saveStore();
    setFeedback("🎉 通关！获得 " + stars + " 星，用时 " + fmtTime(ui.elapsed) + "。", "ok");
    renderLevelGrid();
    renderStats();
  }

  function undo() {
    var last = ui.undoStack.pop();
    if (!last) { setFeedback("没有可撤回的操作了。", "info"); return; }
    if (last.type === "mark") {
      if (last.was) ui.marks[last.r + "," + last.c] = true;
      else delete ui.marks[last.r + "," + last.c];
    } else if (last.type === "cat-add") {
      ui.cats = ui.cats.filter(function (p) { return !(p[0] === last.r && p[1] === last.c); });
    } else if (last.type === "cat-remove") {
      ui.cats.splice(last.index, 0, [0, 0]);
    }
    renderBoard();
    renderStats();
    saveActive();
  }

  function hint() {
    var m = ui.model;
    if (!m || ui.hintUsed) return;
    var h = MeowSolver.nextHint(m.regions, m.n, ui.cats, { givens: m.givens });
    if (!h) { setFeedback("没有可用的提示了。", "info"); return; }
    ui.hintUsed = true;
    setFeedback("💡 " + h.reason, "info");
    renderBoard();
    renderStats();
    var cell = el.board.querySelector('.cell[data-r="' + h.r + '"][data-c="' + h.c + '"]');
    if (cell) {
      cell.classList.add("is-hint");
      setTimeout(function () { cell.classList.remove("is-hint"); }, 4000);
    }
    saveActive();
  }

  function showSolution() {
    var m = ui.model;
    if (!m) return;
    var catSet = {};
    ui.cats.forEach(function (p) { catSet[p[0] + "," + p[1]] = true; });
    m.solution.forEach(function (p) {
      if (!catSet[p[0] + "," + p[1]]) {
        ui.cats.push(p.slice());
        catSet[p[0] + "," + p[1]] = true;
      }
    });
    renderBoard();
    renderStats();
    setFeedback("✨ 已显示完整解答盘面。", "info");
    saveActive();
  }

  /* ---------------- 解题器 ---------------- */

  function solverModel() {
    var source = el.solverSource.value;
    if (source === "custom") {
      var data = JSON.parse(el.solverJson.value);
      var n = Number(data.n);
      if (!n || !Array.isArray(data.regions) || data.regions.length !== n) {
        throw new Error("regions 必须是 n×n 的矩阵");
      }
      return {
        n: n,
        regions: data.regions.map(function (row) { return row.map(Number); }),
        givens: (data.givens || []).map(function (p) { return [Number(p[0]), Number(p[1])]; }),
        colors: data.colors || Bank.DEFAULT_PALETTE.slice(0, n),
      };
    }
    var groupKey;
    if (source === "apk") groupKey = el.solverGroup.value;
    else if (source === "generated") groupKey = el.solverDiff.value;
    else groupKey = "guide";
    var order = Number(el.solverLevel.value) || 1;
    var raw = Bank.getLevel(source, groupKey, order);
    if (!raw) throw new Error("找不到该关卡");
    return Bank.normalize(raw, source);
  }

  function runSolver() {
    var source = el.solverSource.value;
    var model;

    if (source === "apk") {
      var groupKey = el.solverGroup.value;
      el.solverResult.innerHTML = '<div class="verdict">正在加载关卡…</div>';
      Bank.loadApkShard(groupKey).then(function () {
        renderSolverResult();
      }).catch(function (err) {
        el.solverResult.innerHTML = '<div class="verdict bad">加载失败：' + err.message + "</div>";
      });
      return;
    }

    try {
      model = solverModel();
    } catch (err) {
      el.solverResult.innerHTML = '<div class="verdict bad">无法载入题目：' + err.message + "</div>";
      return;
    }
    renderSolverResult(model);
  }

  function renderSolverResult(preloaded) {
    var model = preloaded || null;
    if (!model) {
      try {
        model = solverModel();
      } catch (err) {
        el.solverResult.innerHTML = '<div class="verdict bad">无法载入题目：' + err.message + "</div>";
        return;
      }
    }

    var res = MeowSolver.countSolutions(model.regions, model.n, { limit: 3, givens: model.givens });
    var deduceRes = MeowSolver.deduce(model.regions, model.n, { givens: model.givens });

    var html = "";
    if (res.count === 0) {
      html += '<div class="verdict bad">该盘面在三条规则下无解。</div>';
    } else if (res.count > 1) {
      html += '<div class="verdict bad">该盘面有 ' + res.count + ' 组解（至少 2 组），不满足唯一解要求。</div>';
    } else {
      html += '<div class="verdict ok">✓ 唯一解已确认，全盘可由逻辑推演得出。</div>';
    }

    html += '<div class="solver-board-wrap"><div class="solver-board" style="grid-template-columns:repeat(' +
      model.n + ',auto)">';
    var catSet = {};
    if (res.solution) res.solution.forEach(function (p) { catSet[p[0] + "," + p[1]] = true; });
    for (var r = 0; r < model.n; r++) {
      for (var c = 0; c < model.n; c++) {
        var cls = "cell" + (catSet[r + "," + c] ? " is-cat" : "");
        html += '<div class="' + cls + '" style="background-color:' + model.colors[model.regions[r][c]] + '"></div>';
      }
    }
    html += "</div>";

    html += '<div style="flex:1 1 260px"><h3>猫咪位置</h3><div class="answer-chips">';
    if (res.solution) {
      res.solution.forEach(function (p) {
        html += '<span class="chip cat">R' + (p[0] + 1) + "C" + (p[1] + 1) + "</span>";
      });
    } else {
      html += '<span class="chip">无解</span>';
    }
    html += '</div><h3>推理完成度</h3><p class="muted">' +
      (deduceRes.solved ? "纯逻辑即可完整推出全部 " + model.n + " 只猫。" :
        "推出 " + deduceRes.cats.length + " / " + model.n + " 只，其余需更深入的排除技巧。") +
      "</p></div></div>";

    html += '<div class="steps-panel"><div class="steps-head"><h3>逐步逻辑推理</h3><span class="muted">' +
      deduceRes.steps.length + " 步</span></div><ol class='steps-list'>";
    deduceRes.steps.forEach(function (s) {
      var where = s.cells.map(function (p) { return "R" + (p[0] + 1) + "C" + (p[1] + 1); }).join("、");
      var cls = (s.type === "place" || s.type === "given") ? "step-place" : "step-elim";
      var verb = (s.type === "place" || s.type === "given") ? "放置猫咪" : "排除";
      html += '<li class="' + cls + '">' + where + "：" + verb + " —— " + s.reason + "</li>";
    });
    html += "</ol></div>";

    el.solverResult.innerHTML = html;
  }

  function fillSample() {
    el.solverSource.value = "custom";
    syncSolverFields();
    el.solverJson.value = JSON.stringify({
      n: 5,
      regions: [
        [0, 0, 0, 1, 1],
        [0, 2, 2, 1, 3],
        [4, 4, 2, 3, 3],
        [4, 2, 3, 3, 3],
        [4, 4, 2, 2, 3],
      ],
      givens: [[1, 0]],
    }, null, 2);
    runSolver();
  }

  function syncSolverFields() {
    var src = el.solverSource.value;
    var custom = src === "custom";
    el.solverJsonField.hidden = !custom;
    el.solverDiffField.hidden = custom || src === "apk";
    el.solverLevelField.hidden = custom;
    el.solverGroupField.hidden = src !== "apk";
  }

  function renderSolverGroups() {
    var opts = Bank.apkGroups().map(function (g) {
      return '<option value="' + g.key + '">' + g.modeName + " " + g.n + "×" + g.n + "（" + g.count + " 关）</option>";
    });
    el.solverGroup.innerHTML = opts.join("");
  }

  /* ---------------- 事件绑定 ---------------- */

  function bind() {
    Array.prototype.forEach.call(el.tabs, function (tab) {
      tab.addEventListener("click", function () {
        Array.prototype.forEach.call(el.tabs, function (t) { t.classList.remove("is-active"); });
        Array.prototype.forEach.call(el.views, function (v) { v.classList.remove("is-active"); });
        tab.classList.add("is-active");
        document.getElementById("view-" + tab.dataset.view).classList.add("is-active");
      });
    });

    el.bankSeg.addEventListener("click", function (e) {
      var btn = e.target.closest(".seg-btn");
      if (!btn) return;
      Array.prototype.forEach.call(el.bankSeg.querySelectorAll(".seg-btn"), function (b) { b.classList.remove("is-active"); });
      btn.classList.add("is-active");
      switchBank(btn.dataset.bank);
    });

    el.groupSelect.addEventListener("change", function () {
      switchGroup(el.groupSelect.value);
    });

    el.diffSeg.addEventListener("click", function (e) {
      var btn = e.target.closest(".seg-btn");
      if (!btn) return;
      Array.prototype.forEach.call(el.diffSeg.querySelectorAll(".seg-btn"), function (b) { b.classList.remove("is-active"); });
      btn.classList.add("is-active");
      switchGroup(btn.dataset.diff);
    });

    el.levelJump.addEventListener("change", function () {
      var lvl = Number(el.levelJump.value);
      if (!lvl) return;
      if (lvl > listLength()) {
        setFeedback("这一关不存在（当前组共 " + listLength() + " 关）。", "bad");
        return;
      }
      if (!isUnlocked(lvl)) {
        setFeedback("这一关还没解锁，先通过上一关。", "bad");
        return;
      }
      loadLevel(ui.bank, ui.group, lvl);
    });

    el.btnUndo.addEventListener("click", undo);
    el.btnHint.addEventListener("click", hint);
    el.btnRestart.addEventListener("click", function () { loadLevel(ui.bank, ui.group, ui.level); });
    el.btnSolve.addEventListener("click", showSolution);

    el.toggleAutoMark.addEventListener("change", function () {
      store.settings.autoMark = el.toggleAutoMark.checked;
      saveStore();
    });

    document.addEventListener("keydown", function (e) {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "z") {
        e.preventDefault();
        undo();
      }
    });

    el.solverSource.addEventListener("change", function () {
      syncSolverFields();
    });
    el.btnSolverRun.addEventListener("click", runSolver);
    el.btnSolverSample.addEventListener("click", fillSample);
  }

  function switchBank(bank) {
    ui.bank = bank;
    if (bank === "apk") {
      var groups = Bank.apkGroups();
      ui.group = groups[0].key;
      renderGroupSelect();
      Bank.loadApkShard(ui.group).then(function () {
        loadLevel(ui.bank, ui.group, 1);
      }).catch(function (err) {
        setFeedback("关卡加载失败：" + err.message, "bad");
      });
    } else if (bank === "generated") {
      ui.group = "easy";
      renderGroupSelect();
      loadLevel(ui.bank, ui.group, 1);
    } else {
      ui.group = "guide";
      renderGroupSelect();
      loadLevel(ui.bank, ui.group, 1);
    }
  }

  function switchGroup(groupKey) {
    ui.group = groupKey;
    renderGroupSelect();
    if (ui.bank === "apk") {
      Bank.loadApkShard(groupKey).then(function () {
        loadLevel(ui.bank, groupKey, 1);
      }).catch(function (err) {
        setFeedback("关卡加载失败：" + err.message, "bad");
      });
    } else {
      loadLevel(ui.bank, groupKey, 1);
    }
  }

  /* ---------------- 启动 ---------------- */

  function start() {
    loadStore();
    el.toggleAutoMark.checked = store.settings.autoMark;
    bind();
    renderSolverGroups();
    syncSolverFields();
    Bank.init().then(function () {
      renderSolverGroups();
      renderGroupSelect();
      if (!restoreActive()) {
        switchBank("apk");
      }
    }).catch(function (err) {
      el.feedback.textContent = "题库加载失败：" + err.message;
      el.feedback.className = "feedback bad";
    });
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start);
  else start();
})();
