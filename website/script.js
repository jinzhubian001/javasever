/* ============================================================
   AuroraCraft · 少量 JS
   1) 用 plugins-data.js 的数据动态渲染插件卡片
   2) 复制服务器地址
   3) 背景光晕轻微跟随鼠标（液态感）
   4) 卡片入场动画
   ============================================================ */
(function () {
  "use strict";

  var cfg = window.SERVER_CONFIG || {};
  var plugins = window.PLUGIN_DATA || [];

  /* ---------- 应用占位配置（只需修改 plugins-data.js） ---------- */
  function applyText(id, value) {
    if (!value) return;
    var el = document.getElementById(id);
    if (el) el.textContent = value;
  }
  applyText("server-name", cfg.name);
  applyText("brand-name", cfg.name);
  applyText("server-tagline", cfg.tagline);
  applyText("server-address", cfg.address);
  applyText("address-note", cfg.addressNote);
  applyText("status-text", cfg.status);
  if (cfg.address) {
    var pm = /:(\d+)\s*$/.exec(cfg.address);
    if (pm) applyText("server-port", pm[1]);
  }
  document.querySelectorAll(".footer-name").forEach(function (el) {
    if (cfg.name) el.textContent = cfg.name;
  });
  if (cfg.name) document.title = cfg.name + " · Minecraft 26.3";

  /* ---------- 动态渲染插件列表（数据来自第一部分的实际安装结果） ---------- */
  var grid = document.getElementById("plugin-grid");
  var countEl = document.getElementById("plugin-count");
  if (countEl) countEl.textContent = plugins.length;

  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }

  if (grid) {
    var tagClass = { native: "", dev: " dev", fallback: " fallback" };
    grid.innerHTML = plugins.map(function (p, i) {
      var kind = p.compatKind || "native";
      return '' +
        '<article class="plugin-card glass reveal" style="transition-delay:' + (i % 4) * 60 + 'ms">' +
          '<div class="card-top">' +
            '<div class="plugin-icon">' + esc((p.name || "?").slice(0, 1).toUpperCase()) + '</div>' +
            '<div>' +
              '<div class="plugin-name">' + esc(p.name) + '</div>' +
              '<div class="plugin-ver">v' + esc(p.version) + '</div>' +
            '</div>' +
          '</div>' +
          '<p class="plugin-role">' + esc(p.role) + '</p>' +
          '<div class="plugin-foot">' +
            '<span class="tag' + (tagClass[kind] || "") + '">' + esc(p.compatLabel || "26.3 已验证") + '</span>' +
            (p.source ? '<a class="source-link" href="' + esc(p.source) + '" target="_blank" rel="noopener">来源 ↗</a>' : '') +
          '</div>' +
        '</article>';
    }).join("");
  }

  /* ---------- 复制地址 ---------- */
  var btn = document.getElementById("copy-btn");
  if (btn) {
    btn.addEventListener("click", function () {
      var text = (document.getElementById("server-address") || {}).textContent || "";
      var done = function () {
        btn.textContent = "已复制 ✓";
        btn.classList.add("copied");
        setTimeout(function () { btn.textContent = "复制地址"; btn.classList.remove("copied"); }, 1800);
      };
      if (navigator.clipboard && window.isSecureContext) {
        navigator.clipboard.writeText(text).then(done, fallback);
      } else {
        fallback();
      }
      function fallback() {
        var ta = document.createElement("textarea");
        ta.value = text;
        ta.style.position = "fixed";
        ta.style.opacity = "0";
        document.body.appendChild(ta);
        ta.select();
        try { document.execCommand("copy"); done(); } catch (e) { /* 忽略 */ }
        document.body.removeChild(ta);
      }
    });
  }

  /* ---------- 光晕跟随鼠标 ---------- */
  var root = document.documentElement;
  window.addEventListener("pointermove", function (e) {
    root.style.setProperty("--mx", (e.clientX / window.innerWidth * 100).toFixed(1) + "%");
    root.style.setProperty("--my", (e.clientY / window.innerHeight * 100).toFixed(1) + "%");
  }, { passive: true });

  /* ---------- 唤醒控制台 ----------
     在线版（app.py 提供 /api/*）：按钮真实触发沙箱内唤醒脚本并轮询进度。
     静态版（file:// 或纯静态托管）：降级为第三方 MC 状态 API 只读检测。      */
  (function () {
    var stateEl = document.getElementById("wake-state");
    var stateText = document.getElementById("wake-state-text");
    var hint = document.getElementById("wake-hint");
    var checked = document.getElementById("wake-checked");
    var wakeBtn = document.getElementById("wake-btn");
    var wakeBtnText = document.getElementById("wake-btn-text");
    var refreshBtn = document.getElementById("refresh-btn");
    var logBox = document.getElementById("wake-log");
    var logText = document.getElementById("wake-log-text");
    if (!stateEl || !wakeBtn) return;

    var ADDRESS = (cfg.address || "");
    var API_BASE = (cfg.wakeApi || "").replace(/\/$/, "");
    /* 发布平台的分享链接带 ?sharecode=，网关要求每个请求都携带它，
       否则 /api/* 会返回 403。相对路径请求必须把当前页的查询串补上。 */
    var SHARE_Q = (function () {
      var q = window.location.search || "";
      return q.indexOf("sharecode=") !== -1 ? q : "";
    })();
    function api(path) {
      var sep = path.indexOf("?") === -1 ? "?" : "&";
      return API_BASE + path + (SHARE_Q ? sep + SHARE_Q.slice(1) : "");
    }
    var onlineOnly = false;      // 静态降级模式
    var polling = false;
    var timer = null;

    function mark(id, ok) {
      var el = document.getElementById(id);
      if (!el) return;
      el.textContent = ok ? "✓" : "○";
      el.className = "check-mark " + (ok ? "ok" : "bad");
    }
    function setState(state, text) {
      stateEl.setAttribute("data-state", state);
      if (text) stateText.textContent = text;
    }
    function showLog(steps) {
      if (!logBox || !steps || !steps.length) { if (logBox) logBox.hidden = true; return; }
      logBox.hidden = false;
      logText.textContent = steps.join("\n");
      logBox.querySelector("pre").scrollTop = 99999;
    }
    function busy(on) {
      wakeBtn.disabled = !!on;
      if (refreshBtn) refreshBtn.disabled = !!on;
      wakeBtnText.textContent = on ? "正在唤醒…" : (onlineOnly ? "刷新在线状态" : "唤醒沙箱 / 启动服务器");
    }
    /* 公网地址由隧道守护进程动态分配，每次重连可能变化；
       以 /api/status 返回的 address 为准实时刷新页面显示与复制目标。 */
    function useLiveAddress(addr) {
      if (!addr || addr.indexOf(":") === -1) return;
      ADDRESS = addr;
      applyText("server-address", addr);
      var pm = /:(\d+)\s*$/.exec(addr);
      if (pm) applyText("server-port", pm[1]);
    }
    function apply(d) {
      setState(d.state, d.label);
      mark("chk-sandbox", d.sandbox !== false);
      mark("chk-mc", !!d.mcServer);
      mark("chk-tunnel", !!d.tunnel);
      if (checked) checked.textContent = d.checkedAt || "—";
      var pill = document.getElementById("status-text");
      if (pill && d.label) pill.textContent = d.label;
      // 国内运营商 DNS 有时解析不了 natnps 域名，优先显示 IP 直连地址，
      // 因此优先展示 IP 直连地址，域名仅作备选。
      var preferIp = d.ipAddress && d.ipAddress.indexOf(":") !== -1;
      useLiveAddress(preferIp ? d.ipAddress : d.address);
      var note = document.getElementById("address-note");
      if (note) {
        note.textContent = preferIp
          ? "首选 IP 直连（避开域名解析失败）；地址每次重连会变，请以本页实时显示为准。"
          : (cfg.addressNote || "");
      }
      if (d.state === "online") {
        hint.textContent = "服务器已在线，把 " + ADDRESS + " 填入客户端即可加入（若提示无法解析域名，请用本页显示的 IP 直连地址）。";
      } else if (d.state === "waking") {
        hint.textContent = "正在拉起 Paper 服务端与公网隧道，通常需要 30–90 秒，请稍候…";
      } else if (d.state === "partial") {
        hint.textContent = "部分服务已就绪，正在自动补齐，可点「唤醒」加速恢复。";
      } else {
        hint.textContent = onlineOnly
          ? "当前为静态页面，唤醒需通过在线站点；下方按钮可查询公网实时状态。"
          : "沙箱休眠中，点右侧按钮唤醒；打开本页本身也会触发自动恢复。";
      }
      showLog(d.steps);
      return d;
    }

    function fetchJSON(url, opts, timeout) {
      return new Promise(function (resolve, reject) {
        var ctrl = typeof AbortController !== "undefined" ? new AbortController() : null;
        var t = setTimeout(function () { if (ctrl) ctrl.abort(); reject(new Error("timeout")); }, timeout || 8000);
        var o = Object.assign({}, opts || {});
        if (ctrl) o.signal = ctrl.signal;
        fetch(url, o).then(function (r) {
          if (!r.ok) throw new Error("HTTP " + r.status);
          return r.json();
        }).then(function (j) { clearTimeout(t); resolve(j); })
          .catch(function (e) { clearTimeout(t); reject(e); });
      });
    }

    /* 第三方 API：静态页面降级时查询公网 MC 状态。
       mcstatus.io 对共享域名 + 非标端口更可靠，优先用；失败再退 mcsrvstat.us。 */
    function thirdParty() {
      var primary = "https://api.mcstatus.io/v2/status/java/" + ADDRESS;
      var backup = "https://api.mcsrvstat.us/3/" + ADDRESS;
      function render(on, ver, src) {
        return apply({
          state: on ? "online" : "offline",
          label: on ? "在线 · 公网可访问（第三方检测）" : "离线 · 沙箱可能已休眠",
          sandbox: on, mcServer: on, tunnel: on,
          checkedAt: new Date().toLocaleTimeString("zh-CN", { hour12: false }),
          steps: ["[静态模式] 通过 " + src + " 查询 " + ADDRESS,
                  "online = " + on,
                  on ? ("版本 " + (ver || "?")) : "服务器未响应，沙箱可能处于休眠"]
        });
      }
      return fetchJSON(primary, {}, 12000).then(function (d) {
        var v = (d.version || {}).name_clean || (d.version || {}).name_raw || d.version;
        return render(!!d.online, v, "mcstatus.io");
      }).catch(function () {
        return fetchJSON(backup, {}, 12000).then(function (d) {
          return render(!!d.online, d.version, "mcsrvstat.us");
        });
      });
    }

    function localStatus() {
      return fetchJSON(api("/api/status"), {}, 8000).then(apply);
    }

    function poll(untilDone) {
      if (polling) return;
      polling = true;
      var n = 0;
      clearInterval(timer);
      timer = setInterval(function () {
        n++;
        localStatus().then(function (d) {
          if (!untilDone || d.state === "online" || n >= 40) {
            clearInterval(timer); polling = false; busy(false);
          }
        }).catch(function () {
          if (n >= 3) { clearInterval(timer); polling = false; busy(false); thirdParty().catch(function () {}); }
        });
      }, 3000);
    }

    function refresh() {
      return localStatus().catch(function () {
        onlineOnly = true;
        busy(false);
        return thirdParty();
      });
    }

    wakeBtn.addEventListener("click", function () {
      if (onlineOnly) { refresh(); return; }
      busy(true);
      setState("waking", "正在唤醒沙箱 · 拉起服务中…");
      fetchJSON(api("/api/wake"), { method: "POST" }, 12000).then(function (d) {
        if (d.status) apply(d.status);
        poll(true);
      }).catch(function () {
        onlineOnly = true; busy(false); refresh();
      });
    });
    if (refreshBtn) refreshBtn.addEventListener("click", function () { refresh(); });

    /* 首屏：先探后端，不可用则降级第三方检测 */
    localStatus().catch(function () { onlineOnly = true; busy(false); return thirdParty(); })
      .catch(function () {
        setState("offline", "状态检测失败");
        hint.textContent = "无法连接检测服务；可直接打开在线站点后再试。";
      });
  })();

  /* ---------- 入场动画 ---------- */
  var items = document.querySelectorAll(".reveal");
  if ("IntersectionObserver" in window) {
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) {
        if (en.isIntersecting) { en.target.classList.add("visible"); io.unobserve(en.target); }
      });
    }, { threshold: 0.08 });
    items.forEach(function (el) { io.observe(el); });
  } else {
    items.forEach(function (el) { el.classList.add("visible"); });
  }
})();
