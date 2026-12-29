/*!
 * Meowdoku 本地求解器内核
 * 规则（Star Battle / Queens 变体）：
 *   1) 每个彩色区域恰好 1 只猫
 *   2) 每行、每列恰好 1 只猫
 *   3) 任意两只猫不相邻（含斜角 8 邻域）
 */
(function (root, factory) {
  var api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.MeowSolver = api;
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  var KING = [-1, 0, 1];

  /* ---------------- 基础结构 ---------------- */

  // 由区域矩阵构造“行 / 列 / 区域”三类约束单元
  function buildUnits(regions, n) {
    var rows = [];
    var cols = [];
    var regs = [];
    for (var i = 0; i < n; i++) {
      rows.push({ kind: "row", index: i, cells: [] });
      cols.push({ kind: "col", index: i, cells: [] });
      regs.push({ kind: "region", index: i, cells: [] });
    }
    for (var r = 0; r < n; r++) {
      for (var c = 0; c < n; c++) {
        rows[r].cells.push([r, c]);
        cols[c].cells.push([r, c]);
        regs[regions[r][c]].cells.push([r, c]);
      }
    }
    return { row: rows, col: cols, region: regs, all: rows.concat(cols, regs) };
  }

  function neighbours(r, c, n) {
    var out = [];
    for (var a = 0; a < 3; a++) {
      for (var b = 0; b < 3; b++) {
        if (a === 1 && b === 1) continue;
        var nr = r + KING[a];
        var nc = c + KING[b];
        if (nr < 0 || nc < 0 || nr >= n || nc >= n) continue;
        out.push([nr, nc]);
      }
    }
    return out;
  }

  function rcKey(r, c) {
    return r * 1000 + c;
  }

  /* ---------------- 精确求解（唯一解校验） ---------------- */

  /**
   * 统计满足全部规则的解的个数（最多数到 limit 个）。
   * 返回 { count, solution }，solution 为首组解的 [row, col] 数组。
   */
  function countSolutions(regions, n, options) {
    var opts = options || {};
    var limit = opts.limit || 2;
    var givens = opts.givens || [];
    var forbidden = opts.forbidden || {}; // "r,c" -> true
    var givenRow = {};
    for (var g2 = 0; g2 < givens.length; g2++) {
      givenRow[givens[g2][0]] = givens[g2][1];
    }

    var colsUsed = 0;
    var regsUsed = 0;
    var placed = new Array(n).fill(-1);
    var count = 0;
    var first = null;

    function rec(row, prevCol) {
      if (count >= limit) return;
      var forced = givenRow[row];
      for (var c = 0; c < n; c++) {
        if (forced !== undefined && c !== forced) continue;
        if (colsUsed & (1 << c)) continue;
        if (forbidden[rcKey(row, c)]) continue;
        var reg = regions[row][c];
        if (regsUsed & (1 << reg)) continue;
        if (row > 0 && Math.abs(prevCol - c) <= 1) continue;
        colsUsed |= 1 << c;
        regsUsed |= 1 << reg;
        placed[row] = c;
        if (row === n - 1) {
          count++;
          if (!first) {
            first = placed.map(function (pc, ri) {
              return [ri, pc];
            });
          }
        } else {
          rec(row + 1, c);
        }
        colsUsed &= ~(1 << c);
        regsUsed &= ~(1 << reg);
        placed[row] = -1;
      }
    }

    rec(0, -1);
    return { count: count, solution: first };
  }

  // 便捷：直接求唯一解，解不唯一或无解时返回 null
  function solve(regions, n, givens) {
    var res = countSolutions(regions, n, { limit: 2, givens: givens || [] });
    if (res.count !== 1) return null;
    return res.solution;
  }

  /* ---------------- 逐步逻辑推理 ---------------- */

  var UNIT_NAME = { row: "行", col: "列", region: "区域" };

  /**
   * 用纯逻辑推进推理，返回每一步的依据。
   * 状态：0 = 未定，1 = 猫咪，2 = 已排除(×)
   */
  function deduce(regions, n, options) {
    var opts = options || {};
    var givens = opts.givens || [];
    var units = buildUnits(regions, n);
    var board = [];
    for (var r = 0; r < n; r++) {
      board.push(new Array(n).fill(0));
    }
    var steps = [];
    var cats = [];
    var contradiction = false;
    var progress = true;

    function markX(r, c, reason) {
      if (board[r][c] !== 0) return;
      board[r][c] = 2;
      steps.push({ type: "eliminate", cells: [[r, c]], reason: reason });
    }

    function placeCat(r, c, unit) {
      board[r][c] = 1;
      cats.push([r, c]);
      steps.push({
        type: "place",
        cells: [[r, c]],
        unit: unit,
        reason:
          unit.kind === "row"
            ? "第 " + (unit.index + 1) + " 行只剩 R" + (r + 1) + "C" + (c + 1) + " 一个可用空格，猫咪必落在该格。"
            : unit.kind === "col"
            ? "第 " + (unit.index + 1) + " 列只剩 R" + (r + 1) + "C" + (c + 1) + " 一个可用空格，猫咪必落在该格。"
            : "该颜色区域只剩 R" + (r + 1) + "C" + (c + 1) + " 一个可用空格，猫咪必落在该格。",
      });
    }

    for (var gi = 0; gi < givens.length; gi++) {
      var gr = givens[gi][0];
      var gc = givens[gi][1];
      if (board[gr][gc] === 0) {
        board[gr][gc] = 1;
        cats.push([gr, gc]);
        steps.push({
          type: "given",
          cells: [[gr, gc]],
          reason: "开局预设的猫咪位于 R" + (gr + 1) + "C" + (gc + 1) + "。",
        });
      }
    }

    function emptiesOf(unit) {
      var out = [];
      var hasAnimal = false;
      for (var i = 0; i < unit.cells.length; i++) {
        var cell = unit.cells[i];
        if (board[cell[0]][cell[1]] === 1) hasAnimal = true;
        else if (board[cell[0]][cell[1]] === 0) out.push(cell);
      }
      return { hasAnimal: hasAnimal, empties: out };
    }

    function unitLabel(unit) {
      if (unit.kind === "row") return "第 " + (unit.index + 1) + " 行 ";
      if (unit.kind === "col") return "第 " + (unit.index + 1) + " 列 ";
      return "颜色区域 " + (unit.index + 1) + " ";
    }

    // 当前已被排除的格子集合（供假设检验使用）
    function forbiddenMap() {
      var f = {};
      for (var r = 0; r < n; r++) {
        for (var c = 0; c < n; c++) {
          if (board[r][c] === 2) f[rcKey(r, c)] = true;
        }
      }
      return f;
    }

    /**
     * 规则 E：假设检验（反证法）
     * 逐个尝试排除候选格，若排除后整盘无解，则该格必为猫咪。
     * 逻辑停滞时使用，属于进阶技巧。
     */
    function hypothesisStep() {
      var forbid = forbiddenMap();
      // 已落猫的行/列/区域无需再试探
      var filledRow = {}, filledCol = {}, filledReg = {};
      for (var ci = 0; ci < cats.length; ci++) {
        var cc2 = cats[ci];
        filledRow[cc2[0]] = true;
        filledCol[cc2[1]] = true;
        filledReg[regions[cc2[0]][cc2[1]]] = true;
      }
      var candidates = [];
      for (var r = 0; r < n; r++) {
        for (var c = 0; c < n; c++) {
          if (board[r][c] !== 0) continue;
          if (filledRow[r] || filledCol[c] || filledReg[regions[r][c]]) continue;
          candidates.push([r, c]);
        }
      }
      for (var ci2 = 0; ci2 < candidates.length; ci2++) {
        var cell = candidates[ci2];
        var trial = {};
        for (var key in forbid) if (Object.prototype.hasOwnProperty.call(forbid, key)) trial[key] = true;
        trial[rcKey(cell[0], cell[1])] = true;
        var res = countSolutions(regions, n, { limit: 1, givens: givens, forbidden: trial });
        if (res.count === 0) {
          // 该格放猫后剩余部分有解 -> 必然是它；直接标记为放猫
          return { cell: cell };
        }
      }
      return null;
    }

    while (progress && !contradiction) {
      progress = false;

      // 规则 A：单元内已有猫咪 -> 单元内其余格全部排除
      // 规则 B：单元内只剩一格 -> 该格必为猫咪
      for (var ui = 0; ui < units.all.length; ui++) {
        var unit = units.all[ui];
        var st = emptiesOf(unit);
        if (st.hasAnimal) {
          for (var ei = 0; ei < st.empties.length; ei++) {
            var ec = st.empties[ei];
            markX(ec[0], ec[1], unitLabel(unit) + "已有猫咪，同" + UNIT_NAME[unit.kind] + "的其余空格不能再放猫。");
            progress = true;
          }
        } else if (st.empties.length === 0) {
          contradiction = true;
          break;
        } else if (st.empties.length === 1) {
          placeCat(st.empties[0][0], st.empties[0][1], unit);
          progress = true;
        }
      }
      if (contradiction) break;

      // 规则 C：交叉单元包含排除
      // 若 A 的候选格全部落在 B 的格子范围内，则 A 的猫就在 B 内，
      // 于是 B 中不属于 A 的格子全部排除（行/列/区域两两组合皆适用）。
      for (var ai = 0; ai < units.all.length; ai++) {
        var unitA = units.all[ai];
        var sa = emptiesOf(unitA);
        if (sa.hasAnimal || sa.empties.length === 0) continue;
        var aSet = {};
        for (var q = 0; q < sa.empties.length; q++) aSet[rcKey(sa.empties[q][0], sa.empties[q][1])] = true;
        for (var bi = 0; bi < units.all.length; bi++) {
          var unitB = units.all[bi];
          if (bi === ai || unitB.kind === unitA.kind) continue;
          var inside = true;
          for (var w = 0; w < sa.empties.length; w++) {
            if (!unitContains(unitB, sa.empties[w][0], sa.empties[w][1])) {
              inside = false;
              break;
            }
          }
          if (!inside) continue;
          var sb = emptiesOf(unitB);
          if (sb.hasAnimal) continue;
          for (var ei2 = 0; ei2 < sb.empties.length; ei2++) {
            var bc = sb.empties[ei2];
            if (aSet[rcKey(bc[0], bc[1])]) continue;
            markX(
              bc[0],
              bc[1],
              unitLabel(unitA) + "的候选格全部落在" + unitLabel(unitB) + "内，" +
                unitLabel(unitB) + "猫咪只能落在其它格，故排除该格。"
            );
            progress = true;
          }
        }
      }

      // 规则 D：猫咪周围 8 格（含斜角）排除
      for (var cr = 0; cr < n; cr++) {
        for (var cc = 0; cc < n; cc++) {
          if (board[cr][cc] !== 1) continue;
          var nb = neighbours(cr, cc, n);
          for (var ni = 0; ni < nb.length; ni++) {
            var nr = nb[ni][0];
            var nc = nb[ni][1];
            if (board[nr][nc] === 1) {
              contradiction = true;
              break;
            }
            if (board[nr][nc] === 0) {
              markX(nr, nc, "R" + (cr + 1) + "C" + (cc + 1) + " 的猫咪周围 8 格（含斜角）不能放猫。");
              progress = true;
            }
          }
        }
      }

      // 规则 E：逻辑停滞时启用假设检验（反证法）
      if (!progress && !contradiction) {
        var hyp = hypothesisStep();
        if (hyp) {
          placeCat(hyp.cell[0], hyp.cell[1], {
            kind: "region",
            index: regions[hyp.cell[0]][hyp.cell[1]],
          });
          steps[steps.length - 1].reason =
            "反证法：若 R" + (hyp.cell[0] + 1) + "C" + (hyp.cell[1] + 1) +
            " 不放猫，穷举检验其余所有可能后整盘将无解，因此该格必为猫咪。";
          progress = true;
        }
      }
    }

    var placedCount = 0;
    for (var pr = 0; pr < n; pr++) {
      for (var pc = 0; pc < n; pc++) if (board[pr][pc] === 1) placedCount++;
    }

    return {
      board: board,
      cats: cats,
      steps: steps,
      contradiction: contradiction,
      solved: placedCount === n && !contradiction,
    };
  }

  function unitContains(unit, r, c) {
    for (var i = 0; i < unit.cells.length; i++) {
      if (unit.cells[i][0] === r && unit.cells[i][1] === c) return true;
    }
    return false;
  }

  /* ---------------- 提示 ---------------- */

  /**
   * 给出下一步提示：优先返回纯逻辑可推导的落子；若逻辑推不动，
   * 退回到从唯一解中挑一个尚未落子的格子。
   */
  function nextHint(regions, n, currentCats, options) {
    var opts = options || {};
    var res = countSolutions(regions, n, { limit: 2, givens: opts.givens || [] });
    if (!res.solution) return null;
    var solution = res.solution;
    var have = {};
    for (var i = 0; i < currentCats.length; i++) have[rcKey(currentCats[i][0], currentCats[i][1])] = true;

    var d = deduce(regions, n, { givens: opts.givens || [] });
    for (var s = 0; s < d.steps.length; s++) {
      var st = d.steps[s];
      if (st.type !== "place") continue;
      var cell = st.cells[0];
      if (!have[rcKey(cell[0], cell[1])]) {
        var byHypothesis = st.reason.indexOf("反证法") >= 0;
        return {
          r: cell[0],
          c: cell[1],
          logical: !byHypothesis,
          reason: st.reason,
        };
      }
    }
    for (var k = 0; k < solution.length; k++) {
      if (!have[rcKey(solution[k][0], solution[k][1])]) {
        return {
          r: solution[k][0],
          c: solution[k][1],
          logical: false,
          reason: "纯逻辑暂时推不动了，这一格是唯一解中的猫咪位置。",
        };
      }
    }
    return null;
  }

  /* ---------------- 校验玩家落子 ---------------- */

  /**
   * 检查落子是否合法。返回 { ok, reason }。
   * placed: [[r,c], ...] 当前所有猫咪位置
   */
  function validatePlacement(regions, n, placed, candidate) {
    var r = candidate[0];
    var c = candidate[1];
    var counts = { row: {}, col: {}, region: {} };
    for (var i = 0; i < placed.length; i++) {
      var p = placed[i];
      counts.row[p[0]] = (counts.row[p[0]] || 0) + 1;
      counts.col[p[1]] = (counts.col[p[1]] || 0) + 1;
      counts.region[regions[p[0]][p[1]]] = (counts.region[regions[p[0]][p[1]]] || 0) + 1;
      var nb = neighbours(p[0], p[1], n);
      for (var k = 0; k < nb.length; k++) {
        if (nb[k][0] === r && nb[k][1] === c) {
          return { ok: false, reason: "R" + (r + 1) + "C" + (c + 1) + " 与 R" + (p[0] + 1) + "C" + (p[1] + 1) + " 相邻（含斜角），不能放猫。" };
        }
      }
    }
    if (counts.row[r]) return { ok: false, reason: "第 " + (r + 1) + " 行已经有一只猫了。" };
    if (counts.col[c]) return { ok: false, reason: "第 " + (c + 1) + " 列已经有一只猫了。" };
    if (counts.region[regions[r][c]]) {
      return { ok: false, reason: "该颜色区域已经有一只猫了。" };
    }
    return { ok: true, reason: "" };
  }

  return {
    buildUnits: buildUnits,
    neighbours: neighbours,
    countSolutions: countSolutions,
    solve: solve,
    deduce: deduce,
    nextHint: nextHint,
    validatePlacement: validatePlacement,
  };
});
