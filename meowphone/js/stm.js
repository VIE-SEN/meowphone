/*!
 * 「角色与主题」设置弹窗（主界面 / 游戏界面共用，对应小程序 components/skin-theme-modal）
 * 用法：SkinThemeModal.open({ onChange: fn, onClose: fn })
 *   onChange({skin?, theme?})  选中角色或主题时回调
 */
var SkinThemeModal = (function () {
  var el = null;
  var lastFocus = null;

  function tagInteractive(root) {
    root.querySelectorAll(".stm-tab, .g-item, .t-card, .stm-close").forEach(function (node) {
      node.setAttribute("role", "button");
      node.setAttribute("tabindex", "0");
    });
  }

  function esc(s) {
    return String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  }

  function mediaHtml(src, cls) {
    if (/\.(mp4|webm|mov)$/i.test(src)) {
      return '<video class="' + cls + '" src="' + esc(src) + '" autoplay loop muted playsinline></video>';
    }
    return '<img class="' + cls + '" src="' + esc(src) + '" alt="" />';
  }

  function render(state) {
    var cur = Skins.byId(state.skinId);
    var others = Skins.LIST.filter(function (x) { return x.id !== cur.id; });
    var grid = others.map(function (sk) {
      return '<div class="g-item" data-id="' + sk.id + '">' +
        '<img class="g-icon" src="' + esc(sk.icon) + '" alt="" />' +
        '<span class="g-name">' + esc(sk.name) + "</span></div>";
    }).join("");

    var themes = Themes.LIST.map(function (t) {
      var sw = t.swatches.map(function (c) {
        return '<div class="sw" style="background:' + c + '"></div>';
      }).join("");
      return '<div class="t-card' + (t.key === state.themeKey ? " on" : "") + '" data-key="' + t.key + '"' +
        ' style="background:' + t.bg + ';border-color:' + (t.key === state.themeKey ? t.accent : "transparent") + '">' +
        '<div class="t-top"><div class="t-name" style="color:' + t.text + '">' + esc(t.name) + "</div>" +
        (t.key === state.themeKey ? '<div class="t-check" style="background:' + t.accent + '">✓</div>' : "") +
        "</div>" +
        '<div class="t-desc" style="color:' + t.text + ';opacity:0.65">' + esc(t.desc) + "</div>" +
        '<div class="t-swatches">' + sw + "</div>" +
        '<div class="t-demo">' +
        '<div class="t-demo-btn" style="background:linear-gradient(135deg,' + t.accent + "," + t.accent2 + ')">开始</div>' +
        '<div class="t-demo-pill" style="background:' + t.panel + ";border-color:" + t.accent + ';color:' + t.accent + '">Aa</div>' +
        "</div></div>";
    }).join("");

    var body =
      state.tab === "skin"
        ? '<div class="stm-body">' +
          '<div class="cur-card"><div class="cur-badge">当前使用</div>' +
          '<div class="cur-main"><img class="cur-icon" src="' + esc(cur.icon) + '" alt="" />' +
          '<div class="cur-info"><div class="cur-name">' + esc(cur.name) + "</div>" +
          '<div class="cur-sub">将显示在游戏棋盘的猫上</div></div></div>' +
          '<div class="cur-anims">' +
          '<div class="anim-cell">' + mediaHtml(cur.pass, "anim-img") + '<span class="anim-cap">通关动画</span></div>' +
          '<div class="anim-cell">' + mediaHtml(cur.fail, "anim-img") + '<span class="anim-cap">失败动画</span></div>' +
          "</div></div>" +
          '<div class="grp-title">切换角色</div><div class="grid">' + grid + "</div></div>"
        : '<div class="stm-body"><div class="theme-list">' + themes + "</div></div>";

    el.querySelector(".stm-panel-inner").innerHTML = body;
    tagInteractive(el);
  }

  function open(opts) {
    lastFocus = document.activeElement;
    var s = Store.load();
    var state = {
      tab: "skin",
      skinId: s.settings.skin || 9,
      themeKey: s.settings.theme || "amber",
      onChange: opts && opts.onChange,
      onClose: opts && opts.onClose,
    };

    close();
    el = document.createElement("div");
    el.className = "stm-mask";
    el.innerHTML =
      '<div class="stm-panel theme-' + state.themeKey + '">' +
      '<div class="stm-tabs">' +
      '<div class="stm-tab on" data-tab="skin">角色</div>' +
      '<div class="stm-tab" data-tab="theme">主题</div>' +
      "</div>" +
      '<div class="stm-panel-inner"></div>' +
      '<div class="stm-close">完成</div>' +
      "</div>";
    document.body.appendChild(el);

    render(state);
    el.querySelector('.stm-tab[data-tab="skin"]').focus();

    /* 键盘：Tab 圈定在弹窗内，Enter/Space 触发选项，Esc 关闭并归还焦点 */
    el.addEventListener("keydown", function (e) {
      if (e.key === "Escape") {
        e.preventDefault();
        e.stopPropagation();
        done();
        return;
      }
      if (e.key === "Tab") {
        var items = el.querySelectorAll('[role="button"]');
        if (!items.length) return;
        var first = items[0];
        var last = items[items.length - 1];
        if (e.shiftKey && (document.activeElement === first || !el.contains(document.activeElement))) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && (document.activeElement === last || !el.contains(document.activeElement))) {
          e.preventDefault();
          first.focus();
        }
        return;
      }
      if ((e.key === "Enter" || e.key === " ") && e.target && e.target.getAttribute("role") === "button") {
        e.preventDefault();
        e.target.click();
      }
    });

    el.addEventListener("click", function (e) {
      var t = e.target;
      if (t === el) { // 点遮罩关闭
        done();
        return;
      }
      var tab = t.closest ? t.closest(".stm-tab") : null;
      if (tab) {
        state.tab = tab.dataset.tab;
        el.querySelectorAll(".stm-tab").forEach(function (x) { x.classList.toggle("on", x === tab); });
        render(state);
        return;
      }
      var pick = t.closest ? t.closest(".g-item") : null;
      if (pick) {
        var id = Number(pick.dataset.id);
        if (id === state.skinId) return;
        var hadFocus = el.contains(document.activeElement);
        var st = Store.load();
        st.settings.skin = id;
        Store.save(st);
        state.skinId = id;
        render(state);
        if (hadFocus) el.querySelector('.stm-close').focus();
        if (state.onChange) state.onChange({ skin: Skins.byId(id) });
        return;
      }
      var th = t.closest ? t.closest(".t-card") : null;
      if (th) {
        var key = th.dataset.key;
        if (key === state.themeKey) return;
        var hadThFocus = el.contains(document.activeElement);
        var st2 = Store.load();
        st2.settings.theme = key;
        Store.save(st2);
        state.themeKey = key;
        el.querySelector(".stm-panel").className = "stm-panel theme-" + key;
        render(state);
        if (hadThFocus) {
          var curTh = el.querySelector('.t-card[data-key="' + key + '"]');
          if (curTh) curTh.focus();
        }
        if (state.onChange) state.onChange({ theme: Themes.byKey(key) });
        return;
      }
      if (t.closest && t.closest(".stm-close")) done();
    });

    function done() {
      close();
      if (state.onClose) state.onClose();
    }
  }

  function close() {
    if (el && el.parentNode) el.parentNode.removeChild(el);
    el = null;
    if (lastFocus && document.contains(lastFocus) && typeof lastFocus.focus === "function") {
      lastFocus.focus();
    }
    lastFocus = null;
  }

  return { open: open, close: close };
})();
