/* 码头管理系统 · 纯前端应用
 * 与原版 App.tsx 1:1 对应：三端（乘客 / 售票员 / 管理后台），
 * 动作走 js/api.js（同步 XHR 调后端 /api，token 放 X-Token 请求头），无构建、无外部 JS 库，
 * 图表为纯 SVG 手绘。
 */
(function () {
  "use strict";

  /* ---------------- 工具 ---------------- */
  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }
  function pad(n) { return String(n).padStart(2, "0"); }
  function money(c) { return "¥" + (c / 100).toFixed(c % 100 === 0 ? 0 : 2); }
  function fmtTime(ms) { var d = new Date(ms); return pad(d.getHours()) + ":" + pad(d.getMinutes()); }
  function fmtDate(ms) { var d = new Date(ms); return (d.getMonth() + 1) + "月" + d.getDate() + "日"; }
  function fmtDT(ms) { return fmtDate(ms) + " " + fmtTime(ms); }
  function dateKey(ms) { var d = new Date(ms); return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate()); }
  function todayKey() { return dateKey(Date.now()); }
  function maskId(s) { return s && s.length >= 10 ? s.slice(0, 6) + "********" + s.slice(-4) : (s || ""); }
  function seatLabels(count) {
    var out = [];
    for (var i = 0; i < count; i++) out.push(String.fromCharCode(65 + Math.floor(i / 10)) + ((i % 10) + 1));
    return out;
  }
  function $(id) { return document.getElementById(id); }
  function val(id) { var el = $(id); return el ? el.value : ""; }

  var ICONS = {
    anchor: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="5" r="3"/><line x1="12" y1="22" x2="12" y2="8"/><path d="M5 12H2a10 10 0 0 0 20 0h-3"/></svg>',
    home: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m3 9 9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><polyline points="9 22 9 12 15 12 15 22"/></svg>',
    list: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="8" y="2" width="8" height="4" rx="1"/><path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2"/><path d="M12 11h4"/><path d="M12 16h4"/><path d="M8 11h.01"/><path d="M8 16h.01"/></svg>',
    user: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="8" r="4"/><path d="M4 21v-1a8 8 0 0 1 16 0v1"/></svg>',
    ship: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M2 21c.6.5 1.2 1 2.5 1 2.5 0 2.5-2 5-2 1.3 0 1.9.5 2.5 1 .6.5 1.2 1 2.5 1 2.5 0 2.5-2 5-2 1.3 0 1.9.5 2.5 1"/><path d="M19.38 20A11.6 11.6 0 0 0 21 14l-9-4-9 4c0 2.9.94 5.34 2.81 7.76"/><path d="M19 13V7a2 2 0 0 0-2-2H7a2 2 0 0 0-2 2v6"/><path d="M12 10v4"/><path d="M12 2v3"/></svg>',
    route: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="6" cy="19" r="3"/><path d="M9 19h8.5a3.5 3.5 0 0 0 0-7h-11a3.5 3.5 0 0 1 0-7H15"/><circle cx="18" cy="5" r="3"/></svg>',
    calendar: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="18" rx="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/></svg>',
    users: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/></svg>',
    chart: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="22 7 13.5 15.5 8.5 10.5 2 17"/><polyline points="16 7 22 7 22 13"/></svg>',
    scan: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 7V5a2 2 0 0 1 2-2h2"/><path d="M17 3h2a2 2 0 0 1 2 2v2"/><path d="M21 17v2a2 2 0 0 1-2 2h-2"/><path d="M7 21H5a2 2 0 0 1-2-2v-2"/><line x1="7" y1="12" x2="17" y2="12"/></svg>',
    ticket: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M2 9a3 3 0 0 1 0 6v2a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-2a3 3 0 0 1 0-6V7a2 2 0 0 0-2-2H4a2 2 0 0 0-2 2Z"/><path d="M13 5v2"/><path d="M13 17v2"/><path d="M13 11v2"/></svg>',
    logout: '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><polyline points="16 17 21 12 16 7"/><line x1="21" y1="12" x2="9" y2="12"/></svg>',
    search: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>',
    plus: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>',
    pencil: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M17 3a2.85 2.83 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5Z"/></svg>',
    trash: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 6h18"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6"/><path d="M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/></svg>',
    download: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>',
    check: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"/></svg>',
    chevL: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="15 18 9 12 15 6"/></svg>',
    chevR: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="9 18 15 12 9 6"/></svg>',
    arrowR: '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="5" y1="12" x2="19" y2="12"/><polyline points="12 5 19 12 12 19"/></svg>',
    swap: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m16 3 4 4-4 4"/><path d="M20 7H4"/><path d="m8 21-4-4 4-4"/><path d="M4 17h16"/></svg>',
    badge: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3.85 8.62a4 4 0 0 1 4.78-4.77 4 4 0 0 1 6.74 0 4 4 0 0 1 4.78 4.78 4 4 0 0 1 0 6.74 4 4 0 0 1-4.77 4.78 4 4 0 0 1-6.75 0 4 4 0 0 1-4.78-4.77 4 4 0 0 1 0-6.76Z"/><path d="m9 12 2 2 4-4"/></svg>',
  };
  function icon(name, size) {
    var s = ICONS[name] || '';
    var sz = size || 18;
    s = s.replace(/ width="[^"]*"/, '').replace(/ height="[^"]*"/, '');
    return s.replace('<svg ', '<svg width="' + sz + '" height="' + sz + '" ');
  }

  /* ---------------- 状态 ---------------- */
  var store = new FerryStore();
  var S = { user: null, token: "", data: null, view: "", ready: false };
  var UI = {
    loginMode: "login",
    home: { from: "", to: "", date: todayKey() },
    pordTab: "",
    sched: { date: todayKey(), routeId: 0, shipId: 0, page: 1 },
    routes: { q: "", page: 1 },
    ships: { q: "", page: 1 },
    users: { q: "", role: "", page: 1 },
    ord: { q: "", status: "", date: "", page: 1 },
    statsTab: "sales",
    chk: { code: "", schedId: 0, results: [], banner: null },
    rec: { date: "", schedId: 0, page: 1 },
    detailSchedId: 0,
    batch: null,
    editRoute: null, editShip: null, editSched: null, editUser: null,
    delRoute: 0, delShip: 0, cancelSched: 0,
    rfd: null, chg: null,
  };
  var BK = null; // 购票流程状态
  var countdownTimer = null;
  var pendingFocus = null;
  function restoreFocus() {
    if (!pendingFocus) return;
    var key = pendingFocus; pendingFocus = null;
    var el = document.querySelector('[data-fk="' + key + '"]');
    if (el) {
      el.focus();
      try { var len = el.value.length; el.setSelectionRange(len, len); } catch (e) {}
    }
  }

  function tok() { return S.token || localStorage.getItem("ferry-token") || ""; }
  function toast(msg, ok) {
    var root = $("toast-root");
    root.innerHTML = '<div class="toast ' + (ok === false ? "err" : "ok") + '" role="status">' + esc(msg) + "</div>";
    setTimeout(function () { root.innerHTML = ""; }, 2600);
  }
  function act(fn, onOk) {
    try {
      var r = fn();
      if (onOk) onOk(r);
      return r;
    } catch (e) {
      toast(e && e.message ? e.message : "操作失败，请重试", false);
      return null;
    }
  }
  function refresh() {
    try { S.data = store.getState(tok()); } catch (e) { S.data = null; }
    render();
  }

  /* ---------------- 数据辅助 ---------------- */
  function routeOf(d, s) { for (var i = 0; i < d.routes.length; i++) if (d.routes[i].id === s.routeId) return d.routes[i]; return null; }
  function shipOf(d, s) { for (var i = 0; i < d.ships.length; i++) if (d.ships[i].id === s.shipId) return d.ships[i]; return null; }
  function occupiedMap(d, scheduleId) {
    var m = {};
    d.occupied.forEach(function (o) { if (o.scheduleId === scheduleId) m[o.seatLabel] = o.state; });
    return m;
  }
  function soldCount(d, scheduleId) {
    var n = 0;
    d.occupied.forEach(function (o) { if (o.scheduleId === scheduleId && o.state === "sold") n++; });
    return n;
  }
  function occupancy(d, s) {
    var sh = shipOf(d, s);
    if (!sh || !sh.seatCount) return 0;
    return Math.round((soldCount(d, s.id) / sh.seatCount) * 100);
  }
  function schedStatus(s) {
    var now = Date.now();
    if (s.status === "cancelled") return { label: "已取消", color: "var(--red)" };
    if (s.status === "draft") return { label: "待发布", color: "var(--orange)" };
    if (now < s.departAt) return { label: "售票中", color: "var(--green)" };
    if (now < s.arriveAt) return { label: "已发船", color: "var(--accent)" };
    return { label: "已完成", color: "var(--dim)" };
  }
  var ORDER_LABEL = {
    pending: ["待支付", "var(--orange)"], paid: ["已支付", "var(--green)"],
    checked: ["已检票", "var(--accent)"], cancelled: ["已取消", "var(--dim)"],
    refunded: ["已退票", "var(--red)"], changed: ["已改签", "var(--accent)"],
  };
  var TICKET_LABEL = {
    locked: ["待支付", "var(--orange)"], sold: ["待检票", "var(--green)"],
    checked: ["已检票", "var(--accent)"], refunded: ["已退票", "var(--red)"],
    cancelled: ["已取消", "var(--dim)"],
  };
  var ROLE_LABEL = { admin: "管理员", seller: "售票员", passenger: "乘客" };
  function badge(label, color) {
    return '<span class="badge" style="color:' + color + ";border-color:" + color + "55;background:" + color + '14">' + esc(label) + "</span>";
  }
  function scheduleHead(d, s) {
    var r = routeOf(d, s), sh = shipOf(d, s);
    return '<span class="flex-wrap" style="display:flex;flex-wrap:wrap;align-items:center;gap:0 0.75rem">'
      + '<span class="display-font" style="font-size:20px;font-weight:700">' + fmtTime(s.departAt) + "</span>"
      + icon("arrowR")
      + '<span class="display-font" style="font-size:20px;font-weight:700">' + fmtTime(s.arriveAt) + "</span>"
      + '<span class="small muted">' + esc(r ? r.fromPort : "") + " → " + esc(r ? r.toPort : "") + "</span>"
      + '<span class="small muted">' + esc(sh ? sh.name : "") + "</span>"
      + '<span class="small muted">' + fmtDate(s.departAt) + "</span></span>";
  }
  function qrPattern(code) {
    var h = 2166136261, cells = "";
    for (var i = 0; i < 121; i++) {
      h ^= code.charCodeAt(i % code.length) + i;
      h = Math.imul(h, 16777619);
      cells += '<span class="' + ((((h >>> 8) & 1) === 1) ? "on" : "") + '"></span>';
    }
    return '<div class="qr" aria-hidden="true">' + cells + "</div>";
  }
  function ticketCard(d, t) {
    var s = null;
    d.schedules.forEach(function (x) { if (x.id === t.scheduleId) s = x; });
    // 待检票但发船已超过 30 分钟 → 视为已过期
    var expired = t.status === "sold" && s && Date.now() > s.departAt + 30 * 60 * 1000;
    var st = expired ? ["已过期", "var(--red)"] : (TICKET_LABEL[t.status] || TICKET_LABEL.sold);
    return '<div class="ticket-card"><div class="stub ticket-stub">' + qrPattern(t.ticketNo) + "</div>"
      + '<div class="body"><div class="flex-between"><span class="strong">' + esc(t.passengerName) + " · " + esc(t.seatLabel) + "座</span>"
      + badge(st[0], st[1]) + "</div>"
      + (s ? '<div class="mt2 small muted">' + scheduleHead(d, s) + "</div>" : "")
      + '<div class="mono-font mt2 xs muted">票号 ' + esc(t.ticketNo) + "</div></div></div>";
  }
  function pagerHTML(page, total, per, fn) {
    var pages = Math.max(1, Math.ceil(total / per));
    if (total <= per) return '<div class="pager"><span>共 ' + total + " 条</span></div>";
    return '<div class="pager"><span>共 ' + total + " 条 · " + page + "/" + pages + " 页</span>"
      + '<span class="btns"><button type="button" aria-label="上一页" ' + (page <= 1 ? "disabled" : "") + ' onclick="' + fn + "(" + (page - 1) + ')">' + icon("chevL") + "</button>"
      + '<button type="button" aria-label="下一页" ' + (page >= pages ? "disabled" : "") + ' onclick="' + fn + "(" + (page + 1) + ')">' + icon("chevR") + "</button></span></div>";
  }
  function metricHTML(label, value) {
    return '<div class="metric"><div class="label">' + esc(label) + '</div><div class="value">' + esc(value) + "</div></div>";
  }

  /* ---------------- 弹窗 ---------------- */
  function openModal(html, wide) {
    $("modal-root").innerHTML = '<div class="modal-backdrop" onclick="if(event.target===this)App.closeModal()">'
      + '<div class="modal-box' + (wide ? " wide" : "") + '" role="dialog">' + html + "</div></div>";
  }
  function closeModal() { $("modal-root").innerHTML = ""; UI.editRoute = UI.editShip = UI.editSched = UI.editUser = null; UI.delRoute = UI.delShip = UI.cancelSched = 0; UI.rfd = null; UI.chg = null; UI.batch = null; UI.detailSchedId = 0; }
  function modalHead(title) {
    return '<div class="modal-head"><h3>' + esc(title) + '</h3><button type="button" aria-label="关闭" onclick="App.closeModal()">✕</button></div>';
  }
  function confirmHTML(title, body, confirmLabel, onConfirm) {
    return modalHead(title) + '<div class="modal-body"><p style="font-size:14px;line-height:1.7;margin:0 0 1.25rem">' + esc(body) + "</p>"
      + '<div style="display:flex;justify-content:flex-end;gap:0.5rem"><button type="button" class="btn btn-ghost" onclick="App.closeModal()">取消</button>'
      + '<button type="button" class="btn btn-danger" onclick="' + onConfirm + '">' + esc(confirmLabel) + "</button></div></div>";
  }

  /* ---------------- SVG 图表（纯手绘，无外部库） ---------------- */
  function svgLineChart(series, keys) {
    // keys: [{key:'sold', name:'售票量', color:'#1d4e79'}, ...]
    var W = 640, H = 200, PL = 36, PR = 12, PT = 12, PB = 26;
    var max = 1;
    series.forEach(function (s) { keys.forEach(function (k) { if (s[k.key] > max) max = s[k.key]; }); });
    var n = series.length;
    function x(i) { return PL + (i * (W - PL - PR)) / Math.max(1, n - 1); }
    function y(v) { return PT + (H - PT - PB) * (1 - v / max); }
    var grid = "";
    for (var g = 0; g <= 4; g++) {
      var gy = PT + ((H - PT - PB) * g) / 4;
      var gv = Math.round((max * (4 - g)) / 4);
      grid += '<line x1="' + PL + '" y1="' + gy + '" x2="' + (W - PR) + '" y2="' + gy + '" stroke="#ddd6c4" stroke-dasharray="3 3"/>'
        + '<text x="' + (PL - 6) + '" y="' + (gy + 4) + '" font-size="11" fill="#6d6a5e" text-anchor="end">' + gv + "</text>";
    }
    var lines = "", dots = "", labels = "";
    keys.forEach(function (k) {
      var pts = series.map(function (s, i) { return x(i).toFixed(1) + "," + y(s[k.key]).toFixed(1); }).join(" ");
      lines += '<polyline points="' + pts + '" fill="none" stroke="' + k.color + '" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round"/>';
      series.forEach(function (s, i) { dots += '<circle cx="' + x(i) + '" cy="' + y(s[k.key]) + '" r="3" fill="' + k.color + '"/>'; });
    });
    series.forEach(function (s, i) {
      labels += '<text x="' + x(i) + '" y="' + (H - 8) + '" font-size="11" fill="#6d6a5e" text-anchor="middle">' + esc(s.label) + "</text>";
    });
    var legend = keys.map(function (k) {
      return '<span style="display:inline-flex;align-items:center;gap:4px;font-size:12px;color:#6d6a5e"><span style="display:inline-block;width:16px;height:3px;background:' + k.color + '"></span>' + esc(k.name) + "</span>";
    }).join('<span style="width:12px"></span>');
    return '<div style="display:flex;gap:12px;margin-bottom:4px">' + legend + "</div>"
      + '<svg class="chart-box" viewBox="0 0 ' + W + " " + H + '" preserveAspectRatio="none" style="height:224px">' + grid + lines + dots + labels + "</svg>";
  }
  function svgBarChart(data, valueKey, color) {
    var W = 640, H = 200, PL = 36, PR = 12, PT = 12, PB = 26;
    var max = 1;
    data.forEach(function (d) { if (d[valueKey] > max) max = d[valueKey]; });
    var n = data.length, bw = Math.min(48, (W - PL - PR) / Math.max(1, n) * 0.55);
    var grid = "";
    for (var g = 0; g <= 4; g++) {
      var gy = PT + ((H - PT - PB) * g) / 4;
      var gv = Math.round((max * (4 - g)) / 4);
      grid += '<line x1="' + PL + '" y1="' + gy + '" x2="' + (W - PR) + '" y2="' + gy + '" stroke="#ddd6c4" stroke-dasharray="3 3"/>'
        + '<text x="' + (PL - 6) + '" y="' + (gy + 4) + '" font-size="11" fill="#6d6a5e" text-anchor="end">' + gv + "</text>";
    }
    var bars = "";
    data.forEach(function (d, i) {
      var cx = PL + ((i + 0.5) * (W - PL - PR)) / n;
      var bh = ((H - PT - PB) * d[valueKey]) / max;
      bars += '<rect x="' + (cx - bw / 2) + '" y="' + (PT + (H - PT - PB) - bh) + '" width="' + bw + '" height="' + bh + '" fill="' + color + '"/>'
        + '<text x="' + cx + '" y="' + (H - 8) + '" font-size="11" fill="#6d6a5e" text-anchor="middle">' + esc(d.name) + "</text>";
    });
    return '<svg class="chart-box" viewBox="0 0 ' + W + " " + H + '" preserveAspectRatio="none" style="height:224px">' + grid + bars + "</svg>";
  }
  function svgPieArcs(stats) {
    // 纯 SVG 扇形饼图（不用 conic-gradient）
    var total = stats.reduce(function (a, r) { return a + r.income; }, 0) || 1;
    var COLORS = ["#142c44", "#1d4e79", "#5b7d9e", "#9db3c6", "#c9bfa5", "#c23b1d"];
    var cx = 88, cy = 88, r = 84, acc = 0, paths = "";
    stats.forEach(function (s, i) {
      var a0 = (acc / total) * Math.PI * 2 - Math.PI / 2;
      acc += s.income;
      var a1 = (acc / total) * Math.PI * 2 - Math.PI / 2;
      if (s.income <= 0) return;
      var large = (a1 - a0) > Math.PI ? 1 : 0;
      var x0 = cx + r * Math.cos(a0), y0 = cy + r * Math.sin(a0);
      var x1 = cx + r * Math.cos(a1), y1 = cy + r * Math.sin(a1);
      paths += '<path d="M' + cx + " " + cy + " L" + x0.toFixed(1) + " " + y0.toFixed(1) + " A" + r + " " + r + " 0 " + large + " 1 " + x1.toFixed(1) + " " + y1.toFixed(1) + ' Z" fill="' + COLORS[i % COLORS.length] + '"/>';
    });
    var legend = stats.map(function (s, i) {
      return '<div style="display:flex;align-items:center;gap:8px;font-size:14px"><span style="width:12px;height:12px;border-radius:3px;background:' + COLORS[i % COLORS.length] + '"></span><span>' + esc(s.name) + '</span><span style="margin-left:auto;font-weight:500">' + money(s.income) + '</span><span style="width:48px;text-align:right" class="muted">' + Math.round((s.income / total) * 100) + "%</span></div>";
    }).join("");
    return '<div style="display:flex;flex-wrap:wrap;align-items:center;gap:24px;padding:8px 0">'
      + '<div style="position:relative;width:176px;height:176px;flex-shrink:0"><svg viewBox="0 0 176 176" width="176" height="176">' + paths + '</svg>'
      + '<div style="position:absolute;inset:26%;display:flex;flex-direction:column;align-items:center;justify-content:center;background:#fff;border-radius:50%"><span class="xs muted">净收入</span><span class="strong">' + money(total) + "</span></div></div>"
      + '<div style="min-width:176px;flex:1;display:grid;gap:10px">' + legend + "</div></div>";
  }

  /* ---------------- 统计辅助 ---------------- */
  function dailySeries(d, days) {
    var out = [];
    var ticketCount = {};
    d.allTickets.forEach(function (t) { if (t.status !== "cancelled") ticketCount[t.orderId] = (ticketCount[t.orderId] || 0) + 1; });
    for (var i = days - 1; i >= 0; i--) {
      var ms = Date.now() - i * 86400000;
      var key = dateKey(ms);
      var orders = d.allOrders.filter(function (o) {
        return o.paidAt && dateKey(o.paidAt) === key && ["paid", "checked", "refunded", "changed"].indexOf(o.status) !== -1;
      });
      var sold = 0, amount = 0;
      orders.forEach(function (o) { sold += ticketCount[o.id] || 0; amount += o.totalCents; });
      var refunded = d.logs.filter(function (l) { return l.type === "refund" && dateKey(l.createdAt) === key; }).length;
      out.push({ date: key, label: fmtDate(ms), sold: sold, refunded: refunded, amount: amount / 100 });
    }
    return out;
  }
  function routeStatsOf(d) {
    var ticketCount = {};
    d.allTickets.forEach(function (t) { if (t.status !== "cancelled") ticketCount[t.orderId] = (ticketCount[t.orderId] || 0) + 1; });
    var paidOrders = d.allOrders.filter(function (o) { return o.status === "paid" || o.status === "checked"; });
    return d.routes.map(function (r) {
      var os = paidOrders.filter(function (o) {
        var s = null;
        d.schedules.forEach(function (x) { if (x.id === o.scheduleId) s = x; });
        return s && s.routeId === r.id;
      });
      var scheds = d.schedules.filter(function (s) { return s.routeId === r.id && s.status !== "cancelled" && s.departAt <= Date.now(); });
      var tickets = 0, income = 0;
      os.forEach(function (o) { tickets += ticketCount[o.id] || 0; income += o.totalCents; });
      var avgOcc = scheds.length ? Math.round(scheds.reduce(function (a, s) { return a + occupancy(d, s); }, 0) / scheds.length) : 0;
      return { name: r.name, tickets: tickets, income: income, avgOcc: avgOcc };
    });
  }
  function sellersOf(d) {
    var ticketCount = {};
    d.allTickets.forEach(function (t) { if (t.status !== "cancelled") ticketCount[t.orderId] = (ticketCount[t.orderId] || 0) + 1; });
    var paidOrders = d.allOrders.filter(function (o) { return o.status === "paid" || o.status === "checked"; });
    return d.users.filter(function (u) { return u.role === "seller"; }).map(function (u) {
      var os = paidOrders.filter(function (o) { return o.sellerId === u.id; });
      var tickets = 0, income = 0;
      os.forEach(function (o) { tickets += ticketCount[o.id] || 0; income += o.totalCents; });
      return { name: u.name, tickets: tickets, income: income };
    }).sort(function (a, b) { return b.income - a.income; });
  }

  /* ---------------- 登录 ---------------- */
  function loginHTML() {
    var m = UI.loginMode;
    var quick = [["管理员", "admin"], ["售票员", "seller"], ["乘客", "passenger"]];
    return '<div style="min-height:100vh">'
      + '<header class="login-top"><div class="login-top-inner">' + icon("anchor")
      + '<h1>码头管理系统</h1><span class="sub">轮渡客运</span></div></header>'
      + '<div class="login-wrap"><div class="login-card">'
      + '<div class="login-tabs">'
      + '<button type="button" class="' + (m === "login" ? "active" : "") + '" onclick="App.setLoginMode(\'login\')">登录</button>'
      + '<button type="button" class="' + (m === "register" ? "active" : "") + '" onclick="App.setLoginMode(\'register\')">注册</button>'
      + "</div>"
      + '<div style="display:grid;gap:12px">'
      + '<label class="field"><span>用户名</span><input id="lg-user" class="input" style="padding-top:10px;padding-bottom:10px" autocomplete="username"></label>'
      + '<label class="field"><span>密码</span><input id="lg-pass" type="password" class="input" style="padding-top:10px;padding-bottom:10px" autocomplete="current-password" onkeydown="if(event.key===\'Enter\'&&App.loginMode()===\'login\')App.doLogin()"></label>'
      + (m === "register"
        ? '<label class="field"><span>姓名</span><input id="lg-name" class="input" style="padding-top:10px;padding-bottom:10px"></label>'
          + '<label class="field"><span>手机号</span><input id="lg-phone" class="input" style="padding-top:10px;padding-bottom:10px" maxlength="11"></label>'
          + '<label class="field"><span>身份证号</span><input id="lg-idcard" class="input" style="padding-top:10px;padding-bottom:10px" maxlength="18"></label>'
        : "")
      + "</div>"
      + '<button type="button" class="btn btn-block btn-lg mt5" onclick="App.' + (m === "login" ? "doLogin" : "doRegister") + '()">' + (m === "login" ? "登录" : "注册") + "</button>"
      + '<div class="mt5" style="border-top:1px solid var(--border);padding-top:16px">'
      + '<div class="small muted mb3">演示账号</div><div class="demo-grid">'
      + quick.map(function (q) {
        return '<button type="button" onclick="App.quickLogin(\'' + q[1] + "')\">" + q[0] + "</button>";
      }).join("")
      + "</div></div></div></div></div>";
  }
  function doLoginInner(username, password) {
    act(function () { return store.login(username, password); }, function (r) { loginAs(r.user, r.token); });
  }
  function loginAs(u, token) {
    localStorage.setItem("ferry-user", JSON.stringify(u));
    localStorage.setItem("ferry-token", token);
    S.user = u; S.token = token;
    S.view = u.role === "admin" ? "overview" : u.role === "seller" ? "checkin" : "home";
    BK = null; UI.chk.results = []; UI.chk.banner = null;
    refresh();
  }
  function logout() {
    localStorage.removeItem("ferry-user");
    localStorage.removeItem("ferry-token");
    S.user = null; S.token = ""; S.data = null; S.view = ""; BK = null;
    stopCountdown();
    render();
  }

  /* ---------------- 座位图 ---------------- */
  function seatMapHTML(seatCount, occupied, selected, max, toggleFn) {
    var labels = seatLabels(seatCount), rows = [];
    for (var i = 0; i < labels.length; i += 10) rows.push(labels.slice(i, i + 10));
    var html = '<div class="seat-legend">'
      + '<span><span class="sw" style="border:1px solid var(--border);background:#fff"></span>可选</span>'
      + '<span><span class="sw" style="background:#cbd5e1"></span>已售</span>'
      + '<span><span class="sw" style="background:var(--signal)"></span>已选 ' + selected.length + "/" + max + "</span>"
      + '<span class="ml-auto" style="display:flex;align-items:center;gap:4px">' + icon("ship", 14) + "船头</span></div>"
      + '<div class="seat-rows">';
    rows.forEach(function (row) {
      html += '<div class="seat-row"><span class="row-label">' + (row[0] ? row[0][0] : "") + "</span>";
      row.forEach(function (seat, i) {
        var occ = !!occupied[seat], sel = selected.indexOf(seat) !== -1;
        html += '<span class="' + (i === 5 ? "aisle" : "") + '"><button type="button" aria-label="座位 ' + seat + '" class="seat'
          + (sel ? " sel" : occ ? " occ" : "") + '" ' + (occ ? "disabled" : "")
          + ' onclick="' + toggleFn + "('" + seat + '\')">' + seat + "</button></span>";
      });
      html += "</div>";
    });
    return html + "</div>";
  }

  /* ---------------- 购票流程 ---------------- */
  function startBooking(sched, mode) {
    BK = {
      mode: mode, step: sched ? 1 : 0, sched: sched || null, date: todayKey(),
      seats: [], passengers: [], pending: null, done: null,
    };
    render();
  }
  function bkToggleSeat(seat) {
    if (BK.seats.indexOf(seat) !== -1) BK.seats = BK.seats.filter(function (x) { return x !== seat; });
    else {
      if (BK.seats.length >= 5) { toast("最多选择 5 个座位", false); return; }
      BK.seats.push(seat); BK.seats.sort();
    }
    render();
  }
  function bkPassengerError(d, p, i) {
    if (!p.name.trim()) return "请填写乘客姓名";
    if (!/^\d{17}[\dXx]$/.test(p.idCard.trim())) return "身份证号须为 18 位";
    if (!/^1\d{10}$/.test(p.phone.trim())) return "手机号须为 11 位数字";
    for (var j = 0; j < BK.passengers.length; j++) {
      if (j !== i && BK.passengers[j].idCard.trim() === p.idCard.trim()) return "同一身份证号同一班次只能购买一张票";
    }
    if (BK.sched) {
      var owned = null;
      d.tickets.forEach(function (t) {
        if (t.scheduleId === BK.sched.id && t.idCard === p.idCard.trim() && ["sold", "checked", "locked"].indexOf(t.status) !== -1) owned = t;
      });
      if (owned) return "该乘客已购买本班次船票（" + owned.seatLabel + "座），如需为他人购票请修改乘客信息";
    }
    return "";
  }
  function bkSubmit() {
    if (!BK.sched) return;
    act(function () {
      return store.createOrder(tok(), {
        scheduleId: BK.sched.id, seats: BK.seats, passengers: BK.passengers, payNow: BK.mode === "seller",
      });
    }, function (r) {
      if (!r) return;
      if (BK.mode === "seller") { BK.done = { orderNo: r.orderNo, ticketNos: r.ticketNos }; toast("出票成功"); }
      else { BK.pending = r; startCountdown(); }
      refresh();
    });
  }
  function bkPay() {
    if (!BK.pending) return;
    act(function () { return store.payOrder(tok(), { orderId: BK.pending.orderId }); }, function () {
      BK.done = { orderNo: BK.pending.orderNo, ticketNos: BK.pending.ticketNos };
      BK.pending = null; stopCountdown(); toast("支付成功"); refresh();
    });
  }
  function startCountdown() {
    stopCountdown();
    countdownTimer = setInterval(function () {
      var el = $("pay-countdown");
      if (!el || !BK || !BK.pending || !BK.pending.expireAt) { stopCountdown(); return; }
      var left = Math.max(0, BK.pending.expireAt - Date.now());
      el.textContent = "剩余支付时间 " + pad(Math.floor(left / 60000)) + ":" + pad(Math.floor((left % 60000) / 1000));
      if (left <= 0) { stopCountdown(); toast("支付超时，订单已取消", false); BK.pending = null; refresh(); }
    }, 1000);
  }
  function stopCountdown() { if (countdownTimer) { clearInterval(countdownTimer); countdownTimer = null; } }

  function bookingHTML(d) {
    var titles = ["选择班次", "选择座位", "乘客信息", BK.mode === "seller" ? "确认出票" : "确认支付"];
    var head = '<div class="flex mb4" style="align-items:center;gap:12px">'
      + '<button type="button" aria-label="返回" class="btn btn-ghost" style="padding:8px" onclick="App.bookingBack()">' + icon("chevL") + "</button>"
      + '<h2 style="font-size:18px;font-weight:600;margin:0">' + (BK.done ? (BK.mode === "seller" ? "出票成功" : "购票成功") : titles[BK.step]) + "</h2>"
      + (!BK.done ? '<div class="steps">' + titles.map(function (t, i) {
        return '<span class="' + (i === BK.step ? "cur" : i < BK.step ? "done-step" : "") + '"><span class="mono-font" style="margin-right:4px">' + (i + 1) + "</span>" + t + "</span>";
      }).join("") + "</div>" : "") + "</div>";

    if (BK.done && BK.sched) {
      return head + '<div class="rise" style="display:grid;gap:12px">'
        + '<div class="notice-ok">' + icon("badge") + "订单 " + esc(BK.done.orderNo) + "</div>"
        + BK.done.ticketNos.map(function (no, i) {
          return ticketCard(d, { ticketNo: no, scheduleId: BK.sched.id, seatLabel: BK.seats[i] || "", passengerName: (BK.passengers[i] || {}).name || "", status: "sold" });
        }).join("")
        + '<button type="button" class="btn btn-block btn-lg" onclick="App.bookingDone()">完成</button></div>';
    }
    if (BK.step === 0) {
      var dayScheds = d.schedules.filter(function (s) { return s.status === "selling" && dateKey(s.departAt) === BK.date && s.departAt > Date.now(); });
      return head + '<div class="rise" style="display:grid;gap:12px">'
        + '<div class="flex gap2"><input aria-label="出发日期" type="date" class="input" style="max-width:11rem" value="' + BK.date + '" onchange="App.bkSetDate(this.value)"></div>'
        + (dayScheds.length === 0 ? '<p class="empty">暂无可售班次</p>' : dayScheds.map(function (s) {
          var sh = shipOf(d, s);
          var left = (sh ? sh.seatCount : 0) - Object.keys(occupiedMap(d, s.id)).length;
          return '<button type="button" class="card" style="display:flex;width:100%;align-items:center;justify-content:space-between;gap:12px;padding:16px;text-align:left" '
            + (left <= 0 ? "disabled" : "") + " onclick=\"App.bkPickSched(" + s.id + ')\">'
            + scheduleHead(d, s)
            + '<span style="text-align:right"><span class="strong accent-text" style="display:block">' + money(s.priceCents) + '</span><span class="xs muted">剩 ' + left + " 座</span></span></button>";
        }).join(""))
        + "</div>";
    }
    if (BK.step === 1 && BK.sched) {
      var ship = shipOf(d, BK.sched);
      var occ = occupiedMap(d, BK.sched.id);
      var remain = ship ? ship.seatCount - Object.keys(occ).length : 0;
      return head + '<div class="card card-pad">'
        + '<div class="flex-between mb4" style="flex-wrap:wrap">' + scheduleHead(d, BK.sched)
        + '<span class="small muted">剩余 ' + remain + " 座 · " + money(BK.sched.priceCents) + "/张</span></div>"
        + seatMapHTML(ship ? ship.seatCount : 0, occ, BK.seats, 5, "App.bkToggleSeat")
        + '<div class="sticky-foot"><span class="small">已选 <b>' + (BK.seats.join("、") || "—") + "</b>"
        + (BK.seats.length > 0 ? '<span class="strong accent-text" style="margin-left:8px">' + money(BK.sched.priceCents * BK.seats.length) + "</span>" : "")
        + '</span><button type="button" class="btn" ' + (BK.seats.length === 0 ? "disabled" : "") + ' onclick="App.bkToPassengers()">下一步</button></div></div>';
    }
    if (BK.step === 2 && BK.sched) {
      var valid = BK.passengers.length > 0 && BK.passengers.every(function (p, i) { return !bkPassengerError(d, p, i); });
      return head + '<div class="rise" style="display:grid;gap:12px">'
        + BK.seats.map(function (seat, i) {
          var p = BK.passengers[i] || { name: "", idCard: "", phone: "" };
          var err = (p.name || p.idCard || p.phone) ? bkPassengerError(d, p, i) : "";
          return '<div class="card card-pad"><div class="strong mb3">' + esc(seat) + "座</div>"
            + '<div class="grid2 grid2-sm">'
            + '<label class="field"><span>姓名</span><input class="input" value="' + esc(p.name) + '" oninput="App.bkSetPassenger(' + i + ",'name',this.value)\"></label>"
            + '<label class="field"><span>身份证号</span><input class="input" maxlength="18" value="' + esc(p.idCard) + '" oninput="App.bkSetPassenger(' + i + ",'idCard',this.value)\"></label>"
            + '<label class="field"><span>手机号</span><input class="input" maxlength="11" value="' + esc(p.phone) + '" oninput="App.bkSetPassenger(' + i + ",'phone',this.value)\"></label>"
            + '</div><p id="perr-' + i + '" class="mt2 small red-text" style="margin-bottom:0">' + esc(err) + "</p></div>";
        }).join("")
        + '<div class="flex-between"><button type="button" class="btn btn-ghost" onclick="App.bkStep(1)">上一步</button>'
        + '<button type="button" id="bk-confirm" class="btn" ' + (valid ? "" : "disabled") + ' onclick="App.bkStep(3)">确认订单</button></div></div>';
    }
    if (BK.step === 3 && BK.sched) {
      var rows = BK.seats.map(function (seat, i) {
        var p = BK.passengers[i] || {};
        return '<div class="row-line"><span>' + esc(p.name || "") + " · " + esc(seat) + "座 · " + esc(maskId(p.idCard || "")) + "</span><span>" + money(BK.sched.priceCents) + "</span></div>";
      }).join("");
      var body = '<div class="card card-pad">' + scheduleHead(d, BK.sched)
        + '<div class="divider"></div>' + rows
        + '<div class="row-line" style="border-top:1px solid var(--border);padding-top:12px;font-size:16px"><span class="strong">合计</span><span class="strong accent-text">' + money(BK.sched.priceCents * BK.seats.length) + "</span></div>";
      if (BK.pending) {
        body += '<div class="mt5"><div class="notice-warn mb3"><span>订单 ' + esc(BK.pending.orderNo) + '</span><span id="pay-countdown">剩余支付时间 —</span></div>'
          + '<button type="button" class="btn btn-signal btn-block btn-lg" onclick="App.bkPay()">确认支付 ' + money(BK.pending.totalCents) + "</button></div>";
      } else {
        body += '<div class="mt5 flex-between"><button type="button" class="btn btn-ghost" onclick="App.bkStep(2)">上一步</button>'
          + '<button type="button" class="btn" style="padding-left:32px;padding-right:32px" onclick="App.bkSubmit()">' + (BK.mode === "seller" ? "确认出票" : "提交订单") + "</button></div>";
      }
      return head + body + "</div>";
    }
    return head;
  }

  /* ---------------- 订单卡片与操作 ---------------- */
  function orderCardHTML(d, user, order) {
    var s = null;
    d.schedules.forEach(function (x) { if (x.id === order.scheduleId) s = x; });
    var tickets = d.tickets.filter(function (t) { return t.orderId === order.id; });
    var st = ORDER_LABEL[order.status] || ORDER_LABEL.pending;
    var seller = order.sellerId ? (function () { var f = null; d.users.forEach(function (u) { if (u.id === order.sellerId) f = u; }); return f; })() : null;
    var open = UI.openOrder === order.id;
    var html = '<div class="card card-pad">'
      + '<button type="button" style="width:100%;text-align:left;background:none;border:0;padding:0" onclick="App.toggleOrder(' + order.id + ')">'
      + '<div class="flex-between"><span class="mono-font xs muted">订单 ' + esc(order.orderNo) + "</span>" + badge(st[0], st[1]) + "</div>"
      + (s ? '<div class="mt2">' + scheduleHead(d, s) + "</div>" : "")
      + '<div class="mt2 flex-wrap small muted"><span>' + tickets.map(function (t) { return esc(t.passengerName) + " " + esc(t.seatLabel) + "座"; }).join("、") + "</span>"
      + (seller ? "<span>售票员 " + esc(seller.name) + "</span>" : "")
      + '<span class="ml-auto strong" style="color:var(--text)">' + money(order.totalCents) + "</span></div></button>";
    if (open) {
      html += '<div class="mt3" style="display:grid;gap:8px;border-top:1px solid var(--border);padding-top:12px">'
        + tickets.map(function (t) { return ticketCard(d, t); }).join("")
        + '<div class="xs muted">下单 ' + fmtDT(order.createdAt) + (order.paidAt ? " · 支付 " + fmtDT(order.paidAt) : "") + "</div></div>";
    }
    html += '<div class="mt3">' + orderActionsHTML(d, user, order) + "</div></div>";
    return html;
  }
  function orderActionsHTML(d, user, order) {
    var s = null;
    d.schedules.forEach(function (x) { if (x.id === order.scheduleId) s = x; });
    var canRefund = order.status === "paid" && s && s.departAt > Date.now();
    var canChange = order.status === "paid" && s && s.departAt - Date.now() >= 3600000;
    var html = '<div class="flex-wrap">';
    if (order.status === "pending") {
      html += '<button type="button" class="btn" onclick="App.payOrder(' + order.id + ')">支付 ' + money(order.totalCents) + "</button>"
        + '<button type="button" class="btn btn-ghost" onclick="App.cancelOrder(' + order.id + ')">取消订单</button>';
    }
    if (canChange && user.role !== "admin") html += '<button type="button" class="btn btn-ghost" onclick="App.openChange(' + order.id + ')">改签</button>';
    if (canRefund) html += '<button type="button" class="btn btn-danger" onclick="App.openRefund(' + order.id + ')">退票</button>';
    return html + "</div>";
  }
  function refundModalHTML(d, order) {
    var s = null;
    d.schedules.forEach(function (x) { if (x.id === order.scheduleId) s = x; });
    var preview = s && s.departAt - Date.now() >= 2 * 3600000 ? order.totalCents : Math.round(order.totalCents * 0.8);
    return modalHead("退票") + '<div class="modal-body"><div style="display:grid;gap:8px;font-size:14px">'
      + '<div class="row-line"><span class="muted">订单金额</span><span>' + money(order.totalCents) + "</span></div>"
      + '<div class="row-line"><span class="muted">手续费</span><span>' + money(order.totalCents - preview) + "</span></div>"
      + '<div class="row-line strong"><span>退款金额</span><span class="accent-text">' + money(preview) + "</span></div>"
      + '<label class="field"><span>退票原因</span><select id="rfd-reason" class="input">'
      + ["行程变更", "重复购票", "天气原因", "其他"].map(function (r) { return "<option>" + r + "</option>"; }).join("")
      + "</select></label></div>"
      + '<div class="mt5" style="display:flex;justify-content:flex-end;gap:8px"><button type="button" class="btn btn-ghost" onclick="App.closeModal()">取消</button>'
      + '<button type="button" class="btn btn-danger" onclick="App.doRefund(' + order.id + ')">确认退票</button></div></div>';
  }
  function changeModalHTML(d, order) {
    var chg = UI.chg;
    var oldS = null;
    d.schedules.forEach(function (x) { if (x.id === order.scheduleId) oldS = x; });
    var ticketCount = d.tickets.filter(function (t) { return t.orderId === order.id; }).length;
    var head = modalHead("改签") + '<div class="modal-body">';
    if (!chg.target) {
      var options = d.schedules.filter(function (s) {
        return oldS && s.routeId === oldS.routeId && s.status === "selling" && s.departAt > Date.now() && s.id !== order.scheduleId;
      }).slice(0, 30);
      return head + '<div style="max-height:55vh;overflow-y:auto;display:grid;gap:8px">'
        + (options.length === 0 ? '<p class="empty">暂无可改签班次</p>' : options.map(function (s) {
          return '<button type="button" class="card" style="display:flex;width:100%;align-items:center;justify-content:space-between;gap:12px;padding:12px;text-align:left" onclick="App.chgPick(' + s.id + ')">'
            + scheduleHead(d, s) + '<span class="strong accent-text">' + money(s.priceCents) + "</span></button>";
        }).join(""))
        + "</div></div>";
    }
    var target = null;
    d.schedules.forEach(function (x) { if (x.id === chg.target) target = x; });
    var ship = target ? shipOf(d, target) : null;
    var diff = target ? target.priceCents * ticketCount - order.totalCents : 0;
    return head + '<div class="flex-between mb3" style="flex-wrap:wrap">' + scheduleHead(d, target)
      + '<button type="button" class="btn-plain" onclick="App.chgBack()">重选班次</button></div>'
      + seatMapHTML(ship ? ship.seatCount : 0, occupiedMap(d, target.id), chg.seats, ticketCount, "App.chgToggleSeat")
      + '<div class="mt4 flex-between" style="border-top:1px solid var(--border);padding-top:16px;font-size:14px"><span>差价 <b class="accent-text">'
      + (diff >= 0 ? "补 " + money(diff) : "退 " + money(-diff)) + "</b></span>"
      + '<button type="button" class="btn" ' + (chg.seats.length !== ticketCount ? "disabled" : "") + ' onclick="App.doChange(' + order.id + "," + target.id + ')">确认改签</button></div></div>';
  }

  /* ---------------- 乘客端 ---------------- */
  function passengerHomeHTML(d) {
    var ports = [];
    d.routes.forEach(function (r) { [r.fromPort, r.toPort].forEach(function (p) { if (ports.indexOf(p) === -1) ports.push(p); }); });
    if (!UI.home.from && ports[0]) UI.home.from = ports[0];
    if (!UI.home.to && ports[1]) UI.home.to = ports[1];
    var rows = d.schedules.filter(function (s) {
      var r = routeOf(d, s);
      return s.status === "selling" && dateKey(s.departAt) === UI.home.date
        && (!UI.home.from || (r && r.fromPort === UI.home.from))
        && (!UI.home.to || (r && r.toPort === UI.home.to));
    });
    var list = '<div class="card"><div class="search-bar-navy">'
      + fmtDate(new Date(UI.home.date + "T00:00:00").getTime()) + " · " + esc(UI.home.from) + " → " + esc(UI.home.to) + " · 共 " + rows.length + " 班</div><div>";
    list += rows.map(function (s) {
      var sh = shipOf(d, s);
      var left = (sh ? sh.seatCount : 0) - Object.keys(occupiedMap(d, s.id)).length;
      var departed = s.departAt <= Date.now();
      return '<div class="sched-row"><div style="min-width:0;flex:1">'
        + '<div style="display:flex;align-items:baseline;gap:8px"><span class="time-big">' + fmtTime(s.departAt) + "</span>"
        + icon("arrowR") + '<span class="time-big">' + fmtTime(s.arriveAt) + "</span></div>"
        + '<div class="small muted" style="margin-top:2px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">' + esc(sh ? sh.name : "") + " · " + esc(sh ? sh.type : "") + " · " + (routeOf(d, s) ? routeOf(d, s).durationMin : "") + '分钟</div></div>'
        + '<div style="flex-shrink:0;text-align:right"><div class="price-big">' + money(s.priceCents) + '</div><div class="xs ' + (left <= 10 && left > 0 ? "orange-text" : "muted") + '">'
        + (departed ? "已发船" : left <= 0 ? "已售罄" : "剩余 " + left + " 座") + "</div></div>"
        + '<button type="button" class="btn btn-signal" style="flex-shrink:0;padding:8px 20px" ' + (departed || left <= 0 ? "disabled" : "") + ' onclick="App.bookSched(' + s.id + ')">' + (departed ? "已发船" : left <= 0 ? "已售罄" : "购票") + "</button></div>";
    }).join("");
    if (!rows.length) list += '<p class="empty">暂无班次</p>';
    list += "</div></div>";
    return '<div class="rise" style="display:grid;gap:16px">'
      + '<div class="card card-pad"><div style="display:flex;align-items:flex-end;gap:8px">'
      + '<label class="field" style="flex:1"><span>出发港口</span><select class="input" style="padding-top:10px;padding-bottom:10px;font-size:16px" onchange="App.homeSet(\'from\',this.value)">'
      + ports.map(function (p) { return '<option ' + (p === UI.home.from ? "selected" : "") + ">" + esc(p) + "</option>"; }).join("") + "</select></label>"
      + '<button type="button" aria-label="交换港口" class="btn btn-ghost" style="padding:10px;margin-bottom:2px" onclick="App.homeSwap()">' + icon("swap") + "</button>"
      + '<label class="field" style="flex:1"><span>到达港口</span><select class="input" style="padding-top:10px;padding-bottom:10px;font-size:16px" onchange="App.homeSet(\'to\',this.value)">'
      + ports.map(function (p) { return '<option ' + (p === UI.home.to ? "selected" : "") + ">" + esc(p) + "</option>"; }).join("") + "</select></label></div>"
      + '<div class="mt3 flex gap2"><input aria-label="出发日期" type="date" class="input" style="flex:1;padding-top:10px;padding-bottom:10px" value="' + UI.home.date + '" onchange="App.homeSet(\'date\',this.value)">'
      + '<button type="button" class="btn" style="padding-left:24px;padding-right:24px" onclick="App.render()">查询</button></div></div>'
      + list + "</div>";
  }
  function passengerOrdersHTML(d, user) {
    var tabs = [["", "全部"], ["pending", "待支付"], ["paid", "已支付"], ["checked", "已检票"], ["refunded", "已退票"], ["cancelled", "已取消"]];
    var rows = d.orders.filter(function (o) { return !UI.pordTab || o.status === UI.pordTab; });
    return '<div class="rise" style="display:grid;gap:12px">'
      + '<div class="order-tabs">' + tabs.map(function (t) {
        return '<button type="button" class="' + (UI.pordTab === t[0] ? "active" : "") + '" onclick="App.setPordTab(\'' + t[0] + "')\">" + t[1] + "</button>";
      }).join("") + "</div>"
      + rows.map(function (o) { return orderCardHTML(d, user, o); }).join("")
      + (rows.length === 0 ? '<p class="empty">暂无订单</p>' : "") + "</div>";
  }
  function profileHTML(d, user) {
    // 我的船票：包含 待检票(sold) / 已检票(checked) / 已退票(refunded) / 已过期(发船超30分钟且未检)
    var myTickets = d.tickets.filter(function (t) {
      return t.status === "sold" || t.status === "checked" || t.status === "refunded";
    })
      .sort(function (a, b) {
        var sa = null, sb = null;
        d.schedules.forEach(function (s) { if (s.id === a.scheduleId) sa = s; if (s.id === b.scheduleId) sb = s; });
        return (sb ? sb.departAt : 0) - (sa ? sa.departAt : 0);
      });
    var html = '<div class="rise" style="display:grid;gap:16px">'
      + '<div class="card card-pad"><div class="flex" style="align-items:center;gap:12px">'
      + '<span class="avatar-circle">' + esc(user.name.slice(0, 1)) + "</span><div><div style=\"font-size:18px;font-weight:600\">" + esc(user.name) + '</div><div class="small muted">' + esc(user.username) + " · " + ROLE_LABEL[user.role] + "</div></div></div>"
      + '<div class="mt4 grid2 grid2-sm">'
      + '<label class="field"><span>姓名</span><input id="pf-name" class="input" value="' + esc(user.name) + '"></label>'
      + '<label class="field"><span>手机号</span><input id="pf-phone" class="input" maxlength="11" value="' + esc(user.phone) + '"></label>'
      + '<label class="field"><span>身份证号</span><input class="input" value="' + esc(maskId(user.idCard)) + '" disabled></label>'
      + '<label class="field"><span>角色</span><input class="input" value="' + ROLE_LABEL[user.role] + '" disabled></label></div>'
      + '<div class="mt4" style="display:flex;justify-content:flex-end"><button type="button" class="btn" onclick="App.saveProfile()">保存</button></div></div>'
      + '<div class="card card-pad"><h3 style="margin:0 0 12px;font-size:16px;font-weight:600">修改密码</h3>'
      + '<div class="grid2 grid2-sm">'
      + '<label class="field"><span>原密码</span><input id="pf-oldpw" type="password" class="input"></label>'
      + '<label class="field"><span>新密码</span><input id="pf-newpw" type="password" class="input"></label></div>'
      + '<div class="mt4" style="display:flex;justify-content:flex-end"><button type="button" class="btn" onclick="App.changePw()">修改密码</button></div></div>';
    if (user.role === "passenger") {
      html += '<div style="display:grid;gap:12px"><h3 style="margin:0;font-size:16px;font-weight:600">我的船票</h3>'
        + myTickets.map(function (t) { return ticketCard(d, t); }).join("")
        + (myTickets.length === 0 ? '<p class="empty">暂无船票</p>' : "") + "</div>";
    }
    return html + '<button type="button" class="btn btn-danger btn-block btn-lg" onclick="App.logout()">' + icon("logout") + "退出登录</button></div>";
  }

  /* ---------------- 售票员端 ---------------- */
  function sellerCheckinHTML(d) {
    // 检票页下拉：默认列今天在售班次；同时把有检票记录 / 有售票的历史班次补进来，便于查改
    var todayScheds = d.schedules.filter(function (s) { return dateKey(s.departAt) === todayKey() && s.status === "selling"; });
    var extraIds = {};
    todayScheds.forEach(function (s) { extraIds[s.id] = true; });
    var checkinSchedIds = {};
    d.checkins.forEach(function (c) {
      d.allTickets.forEach(function (t) { if (t.id === c.ticketId) checkinSchedIds[t.scheduleId] = true; });
    });
    var otherScheds = d.schedules.filter(function (s) {
      return !extraIds[s.id] && checkinSchedIds[s.id] && s.status !== "cancelled";
    });
    var banner = UI.chk.banner
      ? '<div class="mt4" style="display:flex;align-items:center;gap:8px;border-radius:4px;padding:12px 16px;font-weight:500;' + (UI.chk.banner.ok ? "background:#f0f9f2;color:var(--green)" : "background:#fdf3f0;color:var(--red)") + '">'
        + (UI.chk.banner.ok ? '<span class="stamp" style="font-size:14px">已检票</span>' : "✕") + esc(UI.chk.banner.text) + "</div>"
      : "";
    var results = UI.chk.results.map(function (t) {
      var s = null;
      d.schedules.forEach(function (x) { if (x.id === t.scheduleId) s = x; });
      return '<div class="card card-pad" style="border-color:' + (t.valid ? "#86c79a" : "#eec5bb") + '">'
        + '<div class="flex-between" style="flex-wrap:wrap;gap:12px"><div><div style="font-size:18px;font-weight:600">' + esc(t.passengerName) + " · " + esc(t.seatLabel) + "座</div>"
        + (s ? '<div class="mt2">' + scheduleHead(d, s) + "</div>" : "")
        + '<div class="mt2 xs muted">票号 ' + esc(t.ticketNo) + " · " + esc(maskId(t.idCard)) + "</div></div>"
        + (t.valid
          ? '<button type="button" class="btn btn-signal btn-lg" style="padding-left:32px;padding-right:32px" onclick="App.doCheckin(' + t.id + ')">' + icon("check") + "确认检票</button>"
          : '<span style="border-radius:4px;background:#fdf3f0;padding:8px 16px;font-weight:600;color:var(--red)">' + esc(t.reason) + "</span>")
        + "</div></div>";
    }).join("");
    var progress = todayScheds.map(function (s) {
      var ts = d.allTickets.filter(function (t) { return t.scheduleId === s.id && (t.status === "sold" || t.status === "checked"); });
      var done = ts.filter(function (t) { return t.status === "checked"; }).length;
      var r = routeOf(d, s);
      return '<div><div class="mb3 flex-between" style="font-size:14px"><span>' + fmtTime(s.departAt) + " " + esc(r ? r.fromPort : "") + "→" + esc(r ? r.toPort : "") + " · " + esc(shipOf(d, s) ? shipOf(d, s).name : "") + '</span><span class="muted">已检 ' + done + " / 售票 " + ts.length + "</span></div>"
        + '<div class="bar-track"><div class="bar-fill" style="width:' + (ts.length ? (done / ts.length) * 100 : 0) + '%"></div></div></div>';
    }).join("");
    return '<div class="rise" style="max-width:48rem;margin:0 auto;display:grid;gap:16px">'
      + '<div class="card card-pad"><div class="flex gap2" style="flex-direction:column">'
      + '<div class="flex gap2" style="flex-wrap:wrap"><select id="chk-sched" class="input" style="flex:1;min-width:12rem" onchange="App.chkSetSched(this.value)"><option value="0">全部班次</option>'
      + todayScheds.map(function (s) {
        var r = routeOf(d, s);
        return '<option value="' + s.id + '"' + (UI.chk.schedId === s.id ? " selected" : "") + ">" + fmtTime(s.departAt) + " " + esc(r ? r.fromPort : "") + "→" + esc(r ? r.toPort : "") + " " + esc(shipOf(d, s) ? shipOf(d, s).name : "") + "</option>";
      }).join("")
      + (otherScheds.length ? '<optgroup label="其他日期（有检票记录）">' + otherScheds.map(function (s) {
        var r = routeOf(d, s);
        return '<option value="' + s.id + '"' + (UI.chk.schedId === s.id ? " selected" : "") + ">" + fmtDT(s.departAt) + " " + esc(r ? r.fromPort : "") + "→" + esc(r ? r.toPort : "") + "</option>";
      }).join("") + "</optgroup>" : "")
      + "</select></div>"
      + '<div class="flex gap2"><input id="chk-code" class="input" style="flex:1;font-size:16px" placeholder="输入票号或订单号" value="' + esc(UI.chk.code) + '" oninput="App.chkSetCode(this.value)" onkeydown="if(event.key===\'Enter\')App.doLookup()">'
      + '<button type="button" class="btn" style="padding-left:24px;padding-right:24px" onclick="App.doLookup()">' + icon("scan", 17) + "查询</button></div></div>"
      + banner + "</div>"
      + results
      + '<div class="card card-pad"><h3 style="margin:0 0 12px;font-size:16px;font-weight:600">今日班次检票进度</h3><div style="display:grid;gap:12px">'
      + (progress || '<p class="small muted" style="margin:0">暂无班次</p>') + "</div></div></div>";
  }
  function sellerRecordsHTML(d) {
    var me = d.me;
    // 找出"我经手"的票：我售出的订单（seller_id=我）或我作为检票员检过的票
    var myOrderIds = {};
    (d.allOrders || []).forEach(function (o) { if (o.sellerId === me.id) myOrderIds[o.id] = true; });
    var myCheckedTicketIds = {};
    d.checkins.forEach(function (c) { if (c.checkerId === me.id) myCheckedTicketIds[c.ticketId] = true; });

    function isMine(t) {
      return myOrderIds[t.orderId] || myCheckedTicketIds[t.id];
    }

    var schedById = {};
    d.schedules.forEach(function (s) { schedById[s.id] = s; });

    // 需要检票的班次（排除已取消），按发船时间倒序（最近的在前）
    var allScheds = d.schedules.filter(function (s) { return s.status !== "cancelled"; })
      .slice()
      .sort(function (a, b) { return b.departAt - a.departAt; });

    // 只保留"有我的票或有我的检票记录"的班次，供班次下拉使用
    var mySchedIds = {};
    d.allTickets.forEach(function (t) { if (isMine(t)) mySchedIds[t.scheduleId] = true; });

    // 可选日期列表（按日期倒序）
    var dateSet = {};
    allScheds.forEach(function (s) {
      if (mySchedIds[s.id]) dateSet[dateKey(s.departAt)] = true;
    });
    var dates = Object.keys(dateSet).sort().reverse();

    // 筛选：日期 → 班次
    function schedMatch(s) {
      if (UI.rec.date && dateKey(s.departAt) !== UI.rec.date) return false;
      if (UI.rec.schedId && s.id !== UI.rec.schedId) return false;
      return true;
    }

    var rows = d.checkins.map(function (c) {
      var t = null;
      d.allTickets.forEach(function (x) { if (x.id === c.ticketId) t = x; });
      return { c: c, t: t };
    }).filter(function (x) {
      if (!x.t || !isMine(x.t)) return false;
      var s = schedById[x.t.scheduleId];
      return s ? schedMatch(s) : false;
    }).sort(function (a, b) { return b.c.checkedAt - a.c.checkedAt; });

    // 统计口径：只算当前售票员自己经手的票，并跟随日期/班次筛选
    var scope = d.allTickets.filter(function (t) {
      if (!isMine(t)) return false;
      var s = schedById[t.scheduleId];
      if (!s || !schedMatch(s)) return false;
      return t.status === "sold" || t.status === "checked";
    });
    var done = scope.filter(function (t) { return t.status === "checked"; }).length;

    // 日期下拉
    var dateOptions = '<option value="">全部日期</option>' + dates.map(function (dk) {
      var label = dk === todayKey() ? (dk + "（今天）") : dk;
      return '<option value="' + dk + '"' + (UI.rec.date === dk ? " selected" : "") + ">" + label + "</option>";
    }).join("");

    // 班次下拉：按日期分组
    var schedGroups = {};
    allScheds.forEach(function (s) {
      if (!mySchedIds[s.id]) return;
      if (UI.rec.date && dateKey(s.departAt) !== UI.rec.date) return;
      var dk = dateKey(s.departAt);
      (schedGroups[dk] = schedGroups[dk] || []).push(s);
    });
    var schedOptionsHtml = Object.keys(schedGroups).sort().reverse().map(function (dk) {
      return '<optgroup label="' + dk + '">' + schedGroups[dk].map(function (s) {
        var r = routeOf(d, s);
        var ship = shipOf(d, s);
        return '<option value="' + s.id + '"' + (UI.rec.schedId === s.id ? " selected" : "") + ">"
          + fmtTime(s.departAt) + " " + esc(r ? r.fromPort : "") + "→" + esc(r ? r.toPort : "")
          + " " + esc(ship ? ship.name : "") + "</option>";
      }).join("") + "</optgroup>";
    }).join("");

    var per = 12, pageRows = rows.slice((UI.rec.page - 1) * per, UI.rec.page * per);
    var filterDesc = (UI.rec.date || UI.rec.schedId)
      ? "当前筛选：" + (UI.rec.date || "全部日期") + (UI.rec.schedId && schedById[UI.rec.schedId] ? " · " + fmtDT(schedById[UI.rec.schedId].departAt) : "")
      : "当前显示：全部日期、全部班次";

    return '<div class="rise" style="display:grid;gap:16px">'
      + '<p class="small muted" style="margin:0">以下统计仅含我本人经手的船票（我售出 + 我检票），不含其他售票员或乘客线上自购</p>'
      + '<div class="grid3">' + metricHTML("已检票", String(done)) + metricHTML("总售票", String(scope.length)) + metricHTML("未检票", String(scope.length - done)) + "</div>"
      + '<div class="card card-pad">'
      + '<div class="flex gap2" style="flex-wrap:wrap;align-items:center;margin-bottom:12px">'
      + '<label class="small muted" style="margin:0">日期</label>'
      + '<select class="input input-auto" onchange="App.recSetDate(this.value)">' + dateOptions + "</select>"
      + '<label class="small muted" style="margin:0">班次</label>'
      + '<select class="input input-auto" onchange="App.recSetSched(this.value)"><option value="0">全部班次</option>' + schedOptionsHtml + "</select>"
      + '<span class="small muted" style="margin-left:auto">' + esc(filterDesc) + "</span>"
      + "</div>"
      + '<div class="table-wrap"><table class="min-w-table-lg"><thead><tr><th>检票时间</th><th>乘客</th><th>座位</th><th>班次</th><th>票号</th><th>检票员</th></tr></thead><tbody>'
      + pageRows.map(function (x) {
        var s = null;
        d.schedules.forEach(function (y) { if (y.id === x.t.scheduleId) s = y; });
        var checker = null;
        d.users.forEach(function (u) { if (u.id === x.c.checkerId) checker = u; });
        return "<tr><td>" + fmtDT(x.c.checkedAt) + "</td><td class=\"strong\">" + esc(x.t.passengerName) + "</td><td>" + esc(x.t.seatLabel) + "</td><td>"
          + (s ? fmtDT(s.departAt) + " " + esc(routeOf(d, s) ? routeOf(d, s).name : "") : "") + "</td><td>" + esc(x.t.ticketNo) + "</td><td>" + esc(checker ? checker.name : "") + "</td></tr>";
      }).join("") + "</tbody></table>"
      + (rows.length === 0 ? '<p class="empty">暂无检票记录</p>' : "") + "</div>"
      + pagerHTML(UI.rec.page, rows.length, per, "App.recSetPage") + "</div></div>";
  }
  function sellerPerformanceHTML(d, user) {
    var ticketCount = {};
    d.allTickets.forEach(function (t) { if (t.status !== "cancelled") ticketCount[t.orderId] = (ticketCount[t.orderId] || 0) + 1; });
    var mine = d.allOrders.filter(function (o) { return o.sellerId === user.id && (o.status === "paid" || o.status === "checked"); });
    var todayMine = mine.filter(function (o) { return o.paidAt && dateKey(o.paidAt) === todayKey(); });
    function sum(os) {
      var tickets = 0, income = 0;
      os.forEach(function (o) { tickets += ticketCount[o.id] || 0; income += o.totalCents; });
      return { tickets: tickets, income: income };
    }
    var t = sum(todayMine), all = sum(mine);
    return '<div class="rise" style="display:grid;gap:16px">'
      + '<div class="grid4">' + metricHTML("今日售票", t.tickets + " 张") + metricHTML("今日售票金额", money(t.income))
      + metricHTML("累计售票", all.tickets + " 张") + metricHTML("累计售票金额", money(all.income)) + "</div>"
      + ordersListHTML(d, user) + "</div>";
  }

  /* ---------------- 订单列表（管理/售票员共用） ---------------- */
  function ordersListHTML(d, user) {
    var rows = d.orders.filter(function (o) {
      if (UI.ord.status && o.status !== UI.ord.status) return false;
      if (UI.ord.date && dateKey(o.createdAt) !== UI.ord.date) return false;
      if (!UI.ord.q) return true;
      var names = d.tickets.filter(function (t) { return t.orderId === o.id; }).map(function (t) { return t.passengerName; }).join("");
      return (o.orderNo + names).indexOf(UI.ord.q) !== -1;
    });
    var per = 10, pageRows = rows.slice((UI.ord.page - 1) * per, UI.ord.page * per);
    return '<div><div class="search-row">'
      + '<div class="search-box"><span class="icon">' + icon("search") + '</span><input data-fk="ord-q" class="input" placeholder="订单号 / 乘客姓名" value="' + esc(UI.ord.q) + '" oninput="App.ordSet(\'q\',this.value)"></div>'
      + '<input aria-label="订单日期" type="date" class="input input-auto" value="' + UI.ord.date + '" onchange="App.ordSet(\'date\',this.value)">'
      + '<select aria-label="订单状态" class="input input-auto" onchange="App.ordSet(\'status\',this.value)"><option value="">全部状态</option>'
      + Object.keys(ORDER_LABEL).map(function (k) { return '<option value="' + k + '"' + (UI.ord.status === k ? " selected" : "") + ">" + ORDER_LABEL[k][0] + "</option>"; }).join("")
      + "</select></div>"
      + '<div style="display:grid;gap:12px">' + pageRows.map(function (o) { return orderCardHTML(d, user, o); }).join("")
      + (rows.length === 0 ? '<p class="empty">暂无订单</p>' : "") + "</div>"
      + pagerHTML(UI.ord.page, rows.length, per, "App.ordSetPage") + "</div>";
  }

  /* ---------------- 管理后台：数据概览 ---------------- */
  function scheduleTableHTML(d, rows, actionsFn) {
    if (!rows.length) return '<p class="empty">暂无班次</p>';
    return '<div class="table-wrap"><table class="min-w-table-lg"><thead><tr><th>发船</th><th>航线</th><th>船舶</th><th>票价</th><th>已售/总座</th><th>上座率</th><th>状态</th>' + (actionsFn ? "<th>操作</th>" : "") + "</tr></thead><tbody>"
      + rows.map(function (s) {
        var r = routeOf(d, s), sh = shipOf(d, s), st = schedStatus(s), occ = occupancy(d, s);
        return "<tr><td style=\"white-space:nowrap\">" + fmtDT(s.departAt) + ' <span class="muted">→ ' + fmtTime(s.arriveAt) + "</span></td>"
          + "<td style=\"white-space:nowrap\">" + esc(r ? r.fromPort : "") + " → " + esc(r ? r.toPort : "") + "</td>"
          + "<td style=\"white-space:nowrap\">" + esc(sh ? sh.name : "") + "</td><td>" + money(s.priceCents) + "</td>"
          + "<td>" + soldCount(d, s.id) + "/" + (sh ? sh.seatCount : 0) + '</td><td class="strong ' + (occ < 50 ? "red-text" : "green-text") + '">' + occ + "%</td>"
          + "<td>" + badge(st.label, st.color) + "</td>"
          + (actionsFn ? '<td style="white-space:nowrap">' + actionsFn(s) + "</td>" : "") + "</tr>";
      }).join("") + "</tbody></table></div>";
  }
  function adminOverviewHTML(d) {
    var today = todayKey();
    var todayScheds = d.schedules.filter(function (s) { return dateKey(s.departAt) === today && s.status !== "cancelled"; });
    var series = dailySeries(d, 7);
    var todayStat = series[series.length - 1];
    var avgOcc = todayScheds.length ? Math.round(todayScheds.reduce(function (a, s) { return a + occupancy(d, s); }, 0) / todayScheds.length) : 0;
    return '<div class="rise" style="display:grid;gap:16px">'
      + '<div class="grid4">' + metricHTML("今日售票", (todayStat ? todayStat.sold : 0) + " 张")
      + metricHTML("今日收入", money((todayStat ? todayStat.amount : 0) * 100))
      + metricHTML("今日平均上座率", avgOcc + "%") + metricHTML("今日班次", todayScheds.length + " 班") + "</div>"
      + '<div class="card card-pad"><h3 style="margin:0 0 12px;font-size:16px;font-weight:600">近 7 日售票趋势</h3>'
      + svgLineChart(series, [{ key: "sold", name: "售票量", color: "#1d4e79" }, { key: "refunded", name: "退票量", color: "#c23b1d" }]) + "</div>"
      + '<div class="card card-pad"><h3 style="margin:0 0 12px;font-size:16px;font-weight:600">今日班次</h3>'
      + scheduleTableHTML(d, todayScheds, null) + "</div></div>";
  }

  /* ---------------- 管理后台：航线 / 船舶 ---------------- */
  function adminRoutesHTML(d) {
    var rows = d.routes.filter(function (r) { return (r.name + r.fromPort + r.toPort).indexOf(UI.routes.q) !== -1; });
    var per = 12, pageRows = rows.slice((UI.routes.page - 1) * per, UI.routes.page * per);
    return '<div class="card card-pad"><div class="search-row">'
      + '<div class="search-box"><span class="icon">' + icon("search") + '</span><input data-fk="routes-q" class="input" placeholder="搜索航线 / 港口" value="' + esc(UI.routes.q) + '" oninput="App.routesSetQ(this.value)"></div>'
      + '<button type="button" class="btn ml-auto" onclick="App.openRouteEdit(0)">' + icon("plus") + "新增航线</button></div>"
      + '<div class="table-wrap"><table class="min-w-table"><thead><tr><th>航线名称</th><th>出发港口</th><th>到达港口</th><th>航行时长</th><th>班次</th><th>操作</th></tr></thead><tbody>'
      + pageRows.map(function (r) {
        return "<tr><td class=\"strong\">" + esc(r.name) + "</td><td>" + esc(r.fromPort) + "</td><td>" + esc(r.toPort) + "</td><td>" + r.durationMin + " 分钟</td>"
          + "<td>" + d.schedules.filter(function (s) { return s.routeId === r.id && s.status !== "cancelled"; }).length + "</td>"
          + '<td style="white-space:nowrap"><button type="button" class="btn-plain" onclick="App.openRouteEdit(' + r.id + ')">' + icon("pencil") + "编辑</button>"
          + '<button type="button" class="btn-plain red" onclick="App.openRouteDel(' + r.id + ')">' + icon("trash") + "删除</button></td></tr>";
      }).join("") + "</tbody></table>"
      + (rows.length === 0 ? '<p class="empty">暂无航线</p>' : "") + "</div>"
      + pagerHTML(UI.routes.page, rows.length, per, "App.routesSetPage") + "</div>";
  }
  function adminShipsHTML(d) {
    var rows = d.ships.filter(function (s) { return s.name.indexOf(UI.ships.q) !== -1; });
    var per = 12, pageRows = rows.slice((UI.ships.page - 1) * per, UI.ships.page * per);
    return '<div class="card card-pad"><div class="search-row">'
      + '<div class="search-box"><span class="icon">' + icon("search") + '</span><input data-fk="ships-q" class="input" placeholder="搜索船名" value="' + esc(UI.ships.q) + '" oninput="App.shipsSetQ(this.value)"></div>'
      + '<button type="button" class="btn ml-auto" onclick="App.openShipEdit(0)">' + icon("plus") + "新增船舶</button></div>"
      + '<div class="table-wrap"><table class="min-w-table"><thead><tr><th>船舶名称</th><th>类型</th><th>总座位数</th><th>班次</th><th>操作</th></tr></thead><tbody>'
      + pageRows.map(function (s) {
        return "<tr><td class=\"strong\">" + esc(s.name) + "</td><td>" + esc(s.type) + "</td><td>" + s.seatCount + "</td>"
          + "<td>" + d.schedules.filter(function (x) { return x.shipId === s.id && x.status !== "cancelled"; }).length + "</td>"
          + '<td style="white-space:nowrap"><button type="button" class="btn-plain" onclick="App.openShipEdit(' + s.id + ')">' + icon("pencil") + "编辑</button>"
          + '<button type="button" class="btn-plain red" onclick="App.openShipDel(' + s.id + ')">' + icon("trash") + "删除</button></td></tr>";
      }).join("") + "</tbody></table>"
      + (rows.length === 0 ? '<p class="empty">暂无船舶</p>' : "") + "</div>"
      + pagerHTML(UI.ships.page, rows.length, per, "App.shipsSetPage") + "</div>";
  }
  function routeEditModalHTML(d) {
    var e = UI.editRoute;
    return modalHead(e.id ? "编辑航线" : "新增航线") + '<div class="modal-body"><div style="display:grid;gap:12px">'
      + '<label class="field"><span>航线名称</span><input id="re-name" class="input" value="' + esc(e.name) + '"></label>'
      + '<div class="grid2 grid2-sm"><label class="field"><span>出发港口</span><input id="re-from" class="input" value="' + esc(e.fromPort) + '"></label>'
      + '<label class="field"><span>到达港口</span><input id="re-to" class="input" value="' + esc(e.toPort) + '"></label></div>'
      + '<label class="field"><span>预计航行时长（分钟）</span><input id="re-dur" type="number" class="input" value="' + e.durationMin + '"></label>'
      + '<label class="field"><span>描述</span><input id="re-desc" class="input" value="' + esc(e.description) + '"></label></div>'
      + '<div class="mt5" style="display:flex;justify-content:flex-end;gap:8px"><button type="button" class="btn btn-ghost" onclick="App.closeModal()">取消</button>'
      + '<button type="button" class="btn" onclick="App.saveRoute()">保存</button></div></div>';
  }
  function shipEditModalHTML(d) {
    var e = UI.editShip;
    return modalHead(e.id ? "编辑船舶" : "新增船舶") + '<div class="modal-body"><div style="display:grid;gap:12px">'
      + '<label class="field"><span>船舶名称</span><input id="se-name" class="input" value="' + esc(e.name) + '"></label>'
      + '<div class="grid2 grid2-sm"><label class="field"><span>总座位数</span><input id="se-count" type="number" class="input" value="' + e.seatCount + '"></label>'
      + '<label class="field"><span>船舶类型</span><select id="se-type" class="input">' + ["普通船", "高速船", "豪华船"].map(function (t) { return "<option" + (e.type === t ? " selected" : "") + ">" + t + "</option>"; }).join("") + "</select></label></div>"
      + '<label class="field"><span>描述</span><input id="se-desc" class="input" value="' + esc(e.description) + '"></label></div>'
      + '<div class="mt5" style="display:flex;justify-content:flex-end;gap:8px"><button type="button" class="btn btn-ghost" onclick="App.closeModal()">取消</button>'
      + '<button type="button" class="btn" onclick="App.saveShip()">保存</button></div></div>';
  }

  /* ---------------- 管理后台：班次 ---------------- */
  function toLocalInput(ms) {
    var dt = new Date(ms);
    return dt.getFullYear() + "-" + pad(dt.getMonth() + 1) + "-" + pad(dt.getDate()) + "T" + pad(dt.getHours()) + ":" + pad(dt.getMinutes());
  }
  function adminSchedulesHTML(d) {
    var rows = d.schedules.filter(function (s) {
      return (!UI.sched.date || dateKey(s.departAt) === UI.sched.date)
        && (!UI.sched.routeId || s.routeId === UI.sched.routeId)
        && (!UI.sched.shipId || s.shipId === UI.sched.shipId);
    });
    var per = 12, pageRows = rows.slice((UI.sched.page - 1) * per, UI.sched.page * per);
    return '<div class="card card-pad"><div class="mb4 flex-wrap">'
      + '<input aria-label="班次日期" type="date" class="input input-auto" value="' + UI.sched.date + '" onchange="App.schedSet(\'date\',this.value)">'
      + '<button type="button" class="btn btn-ghost" onclick="App.schedSet(\'date\',\'\')">全部日期</button>'
      + '<select aria-label="航线筛选" class="input input-auto" onchange="App.schedSet(\'routeId\',this.value)"><option value="0">全部航线</option>'
      + d.routes.map(function (r) { return '<option value="' + r.id + '"' + (UI.sched.routeId === r.id ? " selected" : "") + ">" + esc(r.name) + "</option>"; }).join("") + "</select>"
      + '<select aria-label="船舶筛选" class="input input-auto" onchange="App.schedSet(\'shipId\',this.value)"><option value="0">全部船舶</option>'
      + d.ships.map(function (s) { return '<option value="' + s.id + '"' + (UI.sched.shipId === s.id ? " selected" : "") + ">" + esc(s.name) + "</option>"; }).join("") + "</select>"
      + '<span class="ml-auto flex gap2"><button type="button" class="btn btn-ghost" onclick="App.openBatch()">批量生成</button>'
      + '<button type="button" class="btn" onclick="App.openSchedEdit(0)">' + icon("plus") + "新增班次</button></span></div>"
      + scheduleTableHTML(d, pageRows, function (s) {
        var h = '<button type="button" class="btn-plain" onclick="App.openSchedDetail(' + s.id + ')">座位</button>';
        if (s.status === "draft") h += '<button type="button" class="btn-plain" onclick="App.publishSched(' + s.id + ')">发布</button>';
        if (s.status !== "cancelled" && s.departAt > Date.now()) {
          h += '<button type="button" class="btn-plain" onclick="App.openSchedEdit(' + s.id + ')">' + icon("pencil") + "编辑</button>"
            + '<button type="button" class="btn-plain red" onclick="App.openSchedCancel(' + s.id + ')">取消班次</button>';
        }
        return h;
      })
      + pagerHTML(UI.sched.page, rows.length, per, "App.schedSetPage") + "</div>";
  }
  function schedDetailModalHTML(d) {
    var s = null;
    d.schedules.forEach(function (x) { if (x.id === UI.detailSchedId) s = x; });
    if (!s) return "";
    var sh = shipOf(d, s);
    return modalHead("班次座位") + '<div class="modal-body"><div class="mb3 flex-between" style="flex-wrap:wrap;font-size:14px">'
      + scheduleHead(d, s) + '<span class="muted">已售 ' + soldCount(d, s.id) + " · 剩余 " + ((sh ? sh.seatCount : 0) - Object.keys(occupiedMap(d, s.id)).length) + "</span></div>"
      + seatMapHTML(sh ? sh.seatCount : 0, occupiedMap(d, s.id), [], 0, "App.noop") + "</div>";
  }
  function schedEditModalHTML(d) {
    var e = UI.editSched;
    var route = null;
    d.routes.forEach(function (r) { if (r.id === e.routeId) route = r; });
    var arrive = e.departLocal ? new Date(e.departLocal).getTime() + (route ? route.durationMin : 0) * 60000 : 0;
    return modalHead(e.id ? "编辑班次" : "新增班次") + '<div class="modal-body"><div style="display:grid;gap:12px">'
      + '<label class="field"><span>航线</span><select id="sc-route" class="input" onchange="App.schedEditRoute(this.value)">'
      + d.routes.map(function (r) { return '<option value="' + r.id + '"' + (e.routeId === r.id ? " selected" : "") + ">" + esc(r.name) + "（" + r.durationMin + "分钟）</option>"; }).join("") + "</select></label>"
      + '<label class="field"><span>船舶</span><select id="sc-ship" class="input">'
      + d.ships.map(function (s) { return '<option value="' + s.id + '"' + (e.shipId === s.id ? " selected" : "") + ">" + esc(s.name) + "（" + s.seatCount + "座）</option>"; }).join("") + "</select></label>"
      + '<div class="grid2 grid2-sm"><label class="field"><span>发船时间</span><input id="sc-depart" type="datetime-local" class="input" value="' + esc(e.departLocal) + '"></label>'
      + '<label class="field"><span>票价（元）</span><input id="sc-price" type="number" min="1" class="input" value="' + e.price + '"></label></div>'
      + '<label class="field"><span>状态</span><select id="sc-status" class="input"><option value="selling"' + (e.status === "selling" ? " selected" : "") + '>售票中</option><option value="draft"' + (e.status === "draft" ? " selected" : "") + ">待发布</option></select></label>"
      + (e.departLocal ? '<div class="small muted">到达时间 ' + fmtDT(arrive) + "</div>" : "")
      + '</div><div class="mt5" style="display:flex;justify-content:flex-end;gap:8px"><button type="button" class="btn btn-ghost" onclick="App.closeModal()">取消</button>'
      + '<button type="button" class="btn" onclick="App.saveSched()">保存</button></div></div>';
  }
  function batchModalHTML(d) {
    var b = UI.batch;
    return modalHead("批量生成班次") + '<div class="modal-body"><div style="display:grid;gap:12px">'
      + '<label class="field"><span>航线</span><select id="ba-route" class="input">'
      + d.routes.map(function (r) { return '<option value="' + r.id + '"' + (b.routeId === r.id ? " selected" : "") + ">" + esc(r.name) + "</option>"; }).join("") + "</select></label>"
      + '<label class="field"><span>船舶</span><select id="ba-ship" class="input">'
      + d.ships.map(function (s) { return '<option value="' + s.id + '"' + (b.shipId === s.id ? " selected" : "") + ">" + esc(s.name) + "</option>"; }).join("") + "</select></label>"
      + '<div class="grid2 grid2-sm"><label class="field"><span>开始日期</span><input id="ba-start" type="date" class="input" value="' + b.startDate + '"></label>'
      + '<label class="field"><span>结束日期</span><input id="ba-end" type="date" class="input" value="' + b.endDate + '"></label></div>'
      + '<div class="grid2 grid2-sm"><label class="field"><span>每日发船时刻</span><input id="ba-times" class="input" value="' + esc(b.times) + '" placeholder="08:00,14:00"></label>'
      + '<label class="field"><span>票价（元）</span><input id="ba-price" type="number" min="1" class="input" value="' + b.price + '"></label></div>'
      + '</div><div class="mt5" style="display:flex;justify-content:flex-end;gap:8px"><button type="button" class="btn btn-ghost" onclick="App.closeModal()">取消</button>'
      + '<button type="button" class="btn" onclick="App.doBatch()">生成</button></div></div>';
  }

  /* ---------------- 管理后台：用户 ---------------- */
  function adminUsersHTML(d, user) {
    var rows = d.users.filter(function (u) {
      return (!UI.users.role || u.role === UI.users.role) && (u.username + u.name).indexOf(UI.users.q) !== -1;
    });
    var per = 12, pageRows = rows.slice((UI.users.page - 1) * per, UI.users.page * per);
    return '<div class="card card-pad"><div class="search-row">'
      + '<div class="search-box"><span class="icon">' + icon("search") + '</span><input data-fk="users-q" class="input" placeholder="搜索用户名 / 姓名" value="' + esc(UI.users.q) + '" oninput="App.usersSetQ(this.value)"></div>'
      + '<select aria-label="角色筛选" class="input input-auto" onchange="App.usersSetRole(this.value)"><option value="">全部角色</option>'
      + ["admin", "seller", "passenger"].map(function (r) { return '<option value="' + r + '"' + (UI.users.role === r ? " selected" : "") + ">" + ROLE_LABEL[r] + "</option>"; }).join("") + "</select>"
      + '<button type="button" class="btn ml-auto" onclick="App.openUserEdit(0)">' + icon("plus") + "新增用户</button></div>"
      + '<div class="table-wrap"><table class="min-w-table-xl"><thead><tr><th>用户名</th><th>姓名</th><th>角色</th><th>手机号</th><th>身份证号</th><th>状态</th><th>操作</th></tr></thead><tbody>'
      + pageRows.map(function (u) {
        return "<tr><td class=\"strong\">" + esc(u.username) + "</td><td>" + esc(u.name) + "</td><td>" + ROLE_LABEL[u.role] + "</td><td>" + esc(u.phone) + "</td><td>" + esc(maskId(u.idCard)) + "</td>"
          + "<td>" + badge(u.status === "active" ? "正常" : "已禁用", u.status === "active" ? "var(--green)" : "var(--red)") + "</td>"
          + '<td style="white-space:nowrap"><button type="button" class="btn-plain" onclick="App.openUserEdit(' + u.id + ')">' + icon("pencil") + "编辑</button>"
          + (u.id !== user.id ? '<button type="button" class="btn-plain' + (u.status === "active" ? " red" : "") + '" onclick="App.toggleUserStatus(' + u.id + ",'" + (u.status === "active" ? "disabled" : "active") + "')\">" + (u.status === "active" ? "禁用" : "启用") + "</button>" : "")
          + "</td></tr>";
      }).join("") + "</tbody></table>"
      + (rows.length === 0 ? '<p class="empty">暂无用户</p>' : "") + "</div>"
      + pagerHTML(UI.users.page, rows.length, per, "App.usersSetPage") + "</div>";
  }
  function userEditModalHTML(d) {
    var e = UI.editUser;
    return modalHead(e.id ? "编辑用户" : "新增用户") + '<div class="modal-body"><div style="display:grid;gap:12px">'
      + '<div class="grid2 grid2-sm"><label class="field"><span>用户名</span><input id="us-username" class="input" value="' + esc(e.username) + '"></label>'
      + '<label class="field"><span>姓名</span><input id="us-name" class="input" value="' + esc(e.name) + '"></label></div>'
      + '<div class="grid2 grid2-sm"><label class="field"><span>角色</span><select id="us-role" class="input">'
      + ["admin", "seller", "passenger"].map(function (r) { return '<option value="' + r + '"' + (e.role === r ? " selected" : "") + ">" + ROLE_LABEL[r] + "</option>"; }).join("") + "</select></label>"
      + '<label class="field"><span>' + (e.id ? "重置密码" : "密码") + '</span><input id="us-password" type="password" class="input" value="' + esc(e.password) + '"></label></div>'
      + '<label class="field"><span>手机号</span><input id="us-phone" class="input" maxlength="11" value="' + esc(e.phone) + '"></label>'
      + '<label class="field"><span>身份证号</span><input id="us-idcard" class="input" maxlength="18" value="' + esc(e.idCard) + '"></label></div>'
      + '<div class="mt5" style="display:flex;justify-content:flex-end;gap:8px"><button type="button" class="btn btn-ghost" onclick="App.closeModal()">取消</button>'
      + '<button type="button" class="btn" onclick="App.saveUser()">保存</button></div></div>';
  }

  /* ---------------- 管理后台：统计报表 ---------------- */
  function adminStatsHTML(d) {
    var tab = UI.statsTab;
    var series = dailySeries(d, 14);
    var rStats = routeStatsOf(d);
    var sellers = sellersOf(d);
    var paidOrders = d.allOrders.filter(function (o) { return o.status === "paid" || o.status === "checked"; });
    var totalIncome = paidOrders.reduce(function (a, o) { return a + o.totalCents; }, 0);
    var refundLogs = d.logs.filter(function (l) { return l.type === "refund"; });
    var refundTotal = refundLogs.reduce(function (a, l) { return a + l.amountCents; }, 0);
    var refundRate = (paidOrders.length + refundLogs.length) ? Math.round((refundLogs.length / (paidOrders.length + refundLogs.length)) * 1000) / 10 : 0;
    var recentScheds = d.schedules.filter(function (s) { return s.status !== "cancelled" && s.departAt <= Date.now() + 86400000; }).slice(-40).reverse();
    function period(label, from, to) {
      var ss = d.schedules.filter(function (s) {
        return s.status !== "cancelled" && s.departAt <= Date.now() && new Date(s.departAt).getHours() >= from && new Date(s.departAt).getHours() < to;
      });
      return { label: label, occ: ss.length ? Math.round(ss.reduce(function (a, s) { return a + occupancy(d, s); }, 0) / ss.length) : 0 };
    }
    var periods = [period("早班", 0, 12), period("午班", 12, 17), period("晚班", 17, 24)];
    var tabs = [["sales", "售票统计"], ["occupancy", "上座率"], ["income", "收入统计"], ["sellers", "售票员业绩"]];
    var html = '<div class="rise" style="display:grid;gap:16px"><div class="flex-wrap">'
      + tabs.map(function (t) {
        return '<button type="button" class="' + (tab === t[0] ? "active" : "") + '" style="border:0;border-bottom:2px solid ' + (tab === t[0] ? "var(--accent)" : "transparent") + ";background:none;padding:8px 12px;font-size:14px;color:" + (tab === t[0] ? "var(--accent)" : "var(--dim)") + ";font-weight:" + (tab === t[0] ? "500" : "400") + '" onclick="App.setStatsTab(\'' + t[0] + "')\">" + t[1] + "</button>";
      }).join("")
      + '<button type="button" class="btn btn-ghost ml-auto" onclick="App.exportCsv()">' + icon("download") + "导出报表</button></div>";

    if (tab === "sales") {
      html += '<div class="card card-pad"><h3 style="margin:0 0 12px;font-size:16px;font-weight:600">近 14 日售票趋势</h3>'
        + svgLineChart(series, [{ key: "sold", name: "售票量", color: "#1d4e79" }, { key: "refunded", name: "退票量", color: "#c23b1d" }]) + "</div>"
        + '<div class="grid2" style="grid-template-columns:1fr"><div class="card card-pad"><h3 style="margin:0 0 12px;font-size:16px;font-weight:600">航线售票对比</h3>'
        + svgBarChart(rStats, "tickets", "#1d4e79") + "</div>"
        + '<div class="card card-pad"><h3 style="margin:0 0 12px;font-size:16px;font-weight:600">每日售票</h3><div style="max-height:224px;overflow-y:auto"><table><thead><tr><th>日期</th><th>售票</th><th>退票</th><th>金额</th></tr></thead><tbody>'
        + series.slice().reverse().map(function (s) {
          return "<tr><td>" + s.label + "</td><td>" + s.sold + "</td><td>" + s.refunded + "</td><td>" + money(s.amount * 100) + "</td></tr>";
        }).join("") + "</tbody></table></div></div></div>";
    }
    if (tab === "occupancy") {
      html += '<div class="grid3">' + periods.map(function (p) { return metricHTML(p.label + "平均上座率", p.occ + "%"); }).join("") + "</div>"
        + '<div class="grid2" style="grid-template-columns:1fr">'
        + '<div class="card card-pad"><h3 style="margin:0 0 12px;font-size:16px;font-weight:600">航线平均上座率</h3><div style="display:grid;gap:12px">'
        + rStats.slice().sort(function (a, b) { return b.avgOcc - a.avgOcc; }).map(function (r) {
          return '<div><div class="mb3 flex-between" style="font-size:14px"><span>' + esc(r.name) + "</span><b>" + r.avgOcc + '%</b></div><div class="bar-track"><div class="bar-fill' + (r.avgOcc < 50 ? " red" : "") + '" style="width:' + r.avgOcc + '%"></div></div></div>';
        }).join("") + "</div></div>"
        + '<div class="card card-pad"><h3 style="margin:0 0 12px;font-size:16px;font-weight:600">班次上座率</h3><div style="max-height:320px;overflow-y:auto"><table><thead><tr><th>班次</th><th>已售/总座</th><th>上座率</th></tr></thead><tbody>'
        + recentScheds.map(function (s) {
          var occ = occupancy(d, s);
          return '<tr style="' + (occ < 50 ? "background:#fdf3f0" : "") + '"><td>' + fmtDT(s.departAt) + " " + esc(routeOf(d, s) ? routeOf(d, s).name : "") + "</td><td>" + soldCount(d, s.id) + "/" + (shipOf(d, s) ? shipOf(d, s).seatCount : 0) + '</td><td class="strong ' + (occ < 50 ? "red-text" : "green-text") + '">' + occ + "%</td></tr>";
        }).join("") + "</tbody></table></div></div></div>";
    }
    if (tab === "income") {
      html += '<div class="grid4">' + metricHTML("总收入", money(totalIncome + refundTotal)) + metricHTML("退票金额", money(refundTotal))
        + metricHTML("净收入", money(totalIncome)) + metricHTML("退票率", refundRate + "%") + "</div>"
        + '<div class="grid2" style="grid-template-columns:1fr">'
        + '<div class="card card-pad"><h3 style="margin:0 0 12px;font-size:16px;font-weight:600">航线收入构成</h3>' + svgPieArcs(rStats) + "</div>"
        + '<div class="card card-pad"><h3 style="margin:0 0 12px;font-size:16px;font-weight:600">近 14 日收入</h3>' + svgBarChart(series.map(function (s) { return { name: s.label, amount: s.amount }; }), "amount", "#5b7d9e") + "</div></div>";
    }
    if (tab === "sellers") {
      html += '<div class="card card-pad"><h3 style="margin:0 0 12px;font-size:16px;font-weight:600">售票员业绩排行</h3><table><thead><tr><th>排名</th><th>售票员</th><th>售票量</th><th>售票金额</th></tr></thead><tbody>'
        + sellers.map(function (s, i) {
          return "<tr><td>" + (i + 1) + '</td><td class="strong">' + esc(s.name) + "</td><td>" + s.tickets + "</td><td>" + money(s.income) + "</td></tr>";
        }).join("") + "</tbody></table></div>";
    }
    return html + "</div>";
  }
  function exportCsv(d) {
    var series = dailySeries(d, 14);
    var rStats = routeStatsOf(d);
    var sellers = sellersOf(d);
    var lines = ["日期,售票量,退票量,售票金额(元)"]
      .concat(series.map(function (s) { return s.date + "," + s.sold + "," + s.refunded + "," + s.amount; }))
      .concat(["", "航线,售票量,收入(元),平均上座率"])
      .concat(rStats.map(function (r) { return r.name + "," + r.tickets + "," + (r.income / 100) + "," + r.avgOcc + "%"; }))
      .concat(["", "售票员,售票量,售票金额(元)"])
      .concat(sellers.map(function (s) { return s.name + "," + s.tickets + "," + (s.income / 100); }));
    var blob = new Blob(["\ufeff" + lines.join("\n")], { type: "text/csv;charset=utf-8" });
    var a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = "码头统计报表-" + todayKey() + ".csv";
    a.click();
    URL.revokeObjectURL(a.href);
  }

  /* ---------------- 外壳渲染 ---------------- */
  var ADMIN_NAV = [
    ["overview", "数据概览", "chart"], ["routes", "航线管理", "route"], ["ships", "船舶管理", "ship"],
    ["schedules", "班次管理", "calendar"], ["users", "用户管理", "users"], ["orders", "订单管理", "list"],
    ["stats", "统计报表", "chart"], ["profile", "个人中心", "user"],
  ];
  var SELLER_NAV = [
    ["checkin", "检票", "scan"], ["sell", "售票", "ticket"], ["records", "检票记录", "list"],
    ["performance", "我的业绩", "chart"], ["profile", "个人中心", "user"],
  ];
  function staffShellHTML(d, me, nav, bodyHTML) {
    var title = "";
    nav.forEach(function (n) { if (n[0] === S.view) title = n[1]; });
    var week = "日一二三四五六"[new Date().getDay()];
    return '<div class="shell">'
      + '<aside class="sidebar"><div class="sidebar-head">' + icon("anchor")
      + '<div><div class="name">码头管理系统</div><div class="sub">' + (me.role === "admin" ? "管理后台" : "售票台") + "</div></div></div>"
      + "<nav>" + nav.map(function (n, i) {
        return '<button type="button" class="' + (S.view === n[0] ? "active" : "") + '" onclick="App.setView(\'' + n[0] + "')\">"
          + '<span class="num">' + pad(i + 1) + "</span>" + icon(n[2], 18) + esc(n[1]) + "</button>";
      }).join("") + "</nav>"
      + '<div class="sidebar-foot"><div style="font-weight:500">' + esc(me.name) + '</div><div class="role">' + ROLE_LABEL[me.role] + "</div></div></aside>"
      + '<div class="content"><header class="topbar"><div class="topbar-inner"><div style="display:flex;align-items:baseline"><h2>' + esc(title) + '</h2><span class="date">' + fmtDate(Date.now()) + " 星期" + week + "</span></div>"
      + '<div class="flex gap2" style="font-size:14px"><span class="muted">' + esc(me.name) + " · " + ROLE_LABEL[me.role] + '</span>'
      + '<button type="button" aria-label="退出登录" class="btn btn-ghost" style="padding:6px 10px" onclick="App.logout()">' + icon("logout") + "退出</button></div></div>"
      + '<nav class="mobile-nav">' + nav.map(function (n) {
        return '<button type="button" class="' + (S.view === n[0] ? "active" : "") + '" onclick="App.setView(\'' + n[0] + "')\">" + icon(n[2], 18) + esc(n[1]) + "</button>";
      }).join("") + "</nav></header>"
      + '<main class="main rise">' + bodyHTML + "</main></div></div>";
  }
  function render() {
    var app = $("app");
    if (!S.ready) { app.innerHTML = '<div style="display:flex;min-height:100vh;align-items:center;justify-content:center;color:var(--dim)">加载中…</div>'; return; }
    if (!S.user) { app.innerHTML = loginHTML(); return; }
    if (!S.data) {
      app.innerHTML = '<div style="display:flex;min-height:100vh;flex-direction:column;align-items:center;justify-content:center;gap:16px"><p class="muted">加载失败，请重新登录</p><button type="button" class="btn" onclick="App.logout()">重新登录</button></div>';
      return;
    }
    var d = S.data, me = d.me;
    if (me.role === "passenger") {
      var tabs = [["home", "首页", "home"], ["orders", "订单", "list"], ["profile", "我的", "user"]];
      var body = BK ? bookingHTML(d)
        : S.view === "orders" ? passengerOrdersHTML(d, me)
        : S.view === "profile" ? profileHTML(d, me)
        : passengerHomeHTML(d);
      app.innerHTML = '<div class="pax-shell"><main class="pax-main">' + body + "</main>"
        + '<nav class="pax-nav">' + tabs.map(function (t) {
          return '<button type="button" aria-label="' + t[1] + '" class="' + (S.view === t[0] && !BK ? "active" : "") + '" onclick="App.setPaxView(\'' + t[0] + "')\">" + icon(t[2]) + t[1] + "</button>";
        }).join("") + "</nav></div>";
      renderModal(d);
      restoreFocus();
      return;
    }
    var nav = me.role === "admin" ? ADMIN_NAV : SELLER_NAV;
    var bodyHTML = "";
    if (me.role === "admin") {
      if (S.view === "overview") bodyHTML = adminOverviewHTML(d);
      else if (S.view === "routes") bodyHTML = adminRoutesHTML(d);
      else if (S.view === "ships") bodyHTML = adminShipsHTML(d);
      else if (S.view === "schedules") bodyHTML = adminSchedulesHTML(d);
      else if (S.view === "users") bodyHTML = adminUsersHTML(d, me);
      else if (S.view === "orders") bodyHTML = '<div class="card card-pad">' + ordersListHTML(d, me) + "</div>";
      else if (S.view === "stats") bodyHTML = adminStatsHTML(d);
      else if (S.view === "profile") bodyHTML = '<div class="main-narrow" style="margin:0 auto">' + profileHTML(d, me) + "</div>";
    } else {
      if (S.view === "checkin") bodyHTML = sellerCheckinHTML(d);
      else if (S.view === "sell") bodyHTML = '<div class="main-narrow" style="margin:0 auto">' + bookingHTML(d) + "</div>";
      else if (S.view === "records") bodyHTML = sellerRecordsHTML(d);
      else if (S.view === "performance") bodyHTML = sellerPerformanceHTML(d, me);
      else if (S.view === "profile") bodyHTML = '<div class="main-narrow" style="margin:0 auto">' + profileHTML(d, me) + "</div>";
    }
    app.innerHTML = staffShellHTML(d, me, nav, bodyHTML);
    restoreFocus();
    // 检票输入框自动聚焦
    if (S.view === "checkin") { var inp = $("chk-code"); if (inp) inp.focus(); }
    // 渲染后若有待打开的弹窗
    renderModal(d);
  }
  function renderModal(d) {
    if (UI.editRoute) { openModal(routeEditModalHTML(d)); return; }
    if (UI.editShip) { openModal(shipEditModalHTML(d)); return; }
    if (UI.editSched) { openModal(schedEditModalHTML(d)); return; }
    if (UI.editUser) { openModal(userEditModalHTML(d)); return; }
    if (UI.batch) { openModal(batchModalHTML(d)); return; }
    if (UI.detailSchedId) { openModal(schedDetailModalHTML(d), true); return; }
    if (UI.delRoute) { openModal(confirmHTML("删除航线", "确定删除该航线？", "删除", "App.doDelRoute()")); return; }
    if (UI.delShip) { openModal(confirmHTML("删除船舶", "确定删除该船舶？", "删除", "App.doDelShip()")); return; }
    if (UI.cancelSched) { openModal(confirmHTML("取消班次", "取消后已购票订单将自动全额退票，确定取消该班次？", "取消班次", "App.doCancelSched()")); return; }
    if (UI.rfd) {
      var o = null;
      d.orders.forEach(function (x) { if (x.id === UI.rfd) o = x; });
      if (o) openModal(refundModalHTML(d, o));
      return;
    }
    if (UI.chg) {
      var o2 = null;
      d.orders.forEach(function (x) { if (x.id === UI.chg.orderId) o2 = x; });
      if (o2) openModal(changeModalHTML(d, o2), true);
      return;
    }
  }

  /* ---------------- 对外接口 ---------------- */
  var App = {
    noop: function () {},
    render: render,
    closeModal: function () { closeModal(); render(); },
    setLoginMode: function (m) { UI.loginMode = m; render(); },
    loginMode: function () { return UI.loginMode; },
    doLogin: function () { doLoginInner(val("lg-user").trim(), val("lg-pass")); },
    doRegister: function () {
      var f = { username: val("lg-user").trim(), password: val("lg-pass"), name: val("lg-name").trim(), phone: val("lg-phone").trim(), idCard: val("lg-idcard").trim() };
      if (!f.username || f.username.length < 3) { toast("用户名至少 3 位", false); return; }
      if (f.password.length < 6) { toast("密码至少 6 位", false); return; }
      act(function () { return store.register(f); }, function (r) { loginAs(r.user, r.token); });
    },
    quickLogin: function (u) { doLoginInner(u, "123456"); },
    logout: logout,
    setView: function (v) { S.view = v; if (v !== "sell") BK = null; if (v === "sell") startBooking(null, "seller"); else render(); },
    setPaxView: function (v) { S.view = v; BK = null; render(); },
    /* 乘客首页 */
    homeSet: function (k, v) { UI.home[k] = v; render(); },
    homeSwap: function () { var t = UI.home.from; UI.home.from = UI.home.to; UI.home.to = t; render(); },
    bookSched: function (id) {
      var s = null;
      S.data.schedules.forEach(function (x) { if (x.id === id) s = x; });
      startBooking(s, "passenger");
    },
    setPordTab: function (t) { UI.pordTab = t; render(); },
    toggleOrder: function (id) { UI.openOrder = UI.openOrder === id ? 0 : id; render(); },
    /* 购票流程 */
    bkSetDate: function (v) { BK.date = v; render(); },
    bkPickSched: function (id) {
      var s = null;
      S.data.schedules.forEach(function (x) { if (x.id === id) s = x; });
      BK.sched = s; BK.seats = []; BK.step = 1; render();
    },
    bkToggleSeat: bkToggleSeat,
    bkToPassengers: function () {
      // 先调后端预锁座位（5 分钟锁定），失败则 toast 并停留在座位步
      var held = act(function () { return store.holdSeats(BK.sched.id, BK.seats); });
      if (!held) return;
      BK.passengers = BK.seats.map(function (_, i) {
        return BK.passengers[i] || (BK.mode === "passenger" && i === 0
          ? { name: S.user.name, idCard: S.user.idCard, phone: S.user.phone }
          : { name: "", idCard: "", phone: "" });
      });
      BK.step = 2; render();
    },
    bkSetPassenger: function (i, k, v) {
      // 只就地更新错误文案与按钮状态，不整页重渲染（否则输入框会失焦）
      BK.passengers[i] = BK.passengers[i] || { name: "", idCard: "", phone: "" };
      BK.passengers[i][k] = v;
      var p = BK.passengers[i];
      var err = (p.name || p.idCard || p.phone) ? bkPassengerError(S.data, p, i) : "";
      var pe = $("perr-" + i);
      if (pe) pe.textContent = err;
      var btn = $("bk-confirm");
      if (btn) {
        var valid = BK.passengers.length > 0 && BK.passengers.every(function (pp, j) { return !bkPassengerError(S.data, pp, j); });
        btn.disabled = !valid;
      }
    },
    bkStep: function (n) { BK.step = n; render(); },
    bkSubmit: bkSubmit,
    bkPay: bkPay,
    bookingBack: function () {
      stopCountdown();
      BK = null;
      if (S.user && S.user.role === "seller") S.view = "checkin";
      render();
    },
    bookingDone: function () {
      stopCountdown();
      var mode = BK ? BK.mode : "passenger";
      BK = null;
      if (mode === "seller") { S.view = "checkin"; refresh(); }
      else { S.view = "orders"; refresh(); }
    },
    /* 订单操作 */
    payOrder: function (id) {
      act(function () { return store.payOrder(tok(), { orderId: id }); }, function () { toast("支付成功"); refresh(); });
    },
    cancelOrder: function (id) {
      act(function () { return store.cancelOrder(tok(), { orderId: id }); }, function () { toast("订单已取消"); refresh(); });
    },
    openRefund: function (id) { UI.rfd = id; render(); },
    doRefund: function (id) {
      act(function () { return store.refundOrder(tok(), { orderId: id, reason: val("rfd-reason") || "行程变更" }); },
        function (r) { closeModal(); toast("退票成功，退款 " + money(r.refundCents)); refresh(); });
    },
    openChange: function (id) { UI.chg = { orderId: id, target: 0, seats: [] }; render(); },
    chgPick: function (sid) { UI.chg.target = sid; UI.chg.seats = []; render(); },
    chgBack: function () { UI.chg.target = 0; UI.chg.seats = []; render(); },
    chgToggleSeat: function (seat) {
      var c = UI.chg;
      var order = null;
      S.data.orders.forEach(function (o) { if (o.id === c.orderId) order = o; });
      var count = S.data.tickets.filter(function (t) { return t.orderId === c.orderId; }).length;
      if (c.seats.indexOf(seat) !== -1) c.seats = c.seats.filter(function (x) { return x !== seat; });
      else if (c.seats.length < count) { c.seats.push(seat); c.seats.sort(); }
      render();
    },
    doChange: function (orderId, newScheduleId) {
      act(function () { return store.changeOrder(tok(), { orderId: orderId, newScheduleId: newScheduleId, seats: UI.chg.seats }); },
        function (r) {
          closeModal();
          toast(r.diffCents > 0 ? "改签成功，补差价 " + money(r.diffCents) : r.diffCents < 0 ? "改签成功，退差价 " + money(-r.diffCents) : "改签成功");
          refresh();
        });
    },
    /* 个人中心 */
    saveProfile: function () {
      act(function () { return store.updateProfile(tok(), { name: val("pf-name").trim(), phone: val("pf-phone").trim() }); },
        function () { toast("已保存"); refresh(); });
    },
    changePw: function () {
      var oldPw = val("pf-oldpw"), newPw = val("pf-newpw");
      if (newPw.length < 6) { toast("新密码至少 6 位", false); return; }
      act(function () { return store.changePassword(tok(), { oldPassword: oldPw, newPassword: newPw }); },
        function () { toast("密码已修改"); refresh(); });
    },
    /* 售票员检票 */
    chkSetCode: function (v) { UI.chk.code = v; },
    chkSetSched: function (v) { UI.chk.schedId = Number(v); },
    doLookup: function () {
      if (!UI.chk.code.trim()) return;
      act(function () { return store.lookupTicket(tok(), { code: UI.chk.code.trim(), scheduleId: UI.chk.schedId || null }); },
        function (r) { UI.chk.results = r.tickets; UI.chk.banner = null; render(); });
    },
    doCheckin: function (ticketId) {
      act(function () { return store.checkin(tok(), { ticketId: ticketId, scheduleId: UI.chk.schedId || null }); },
        function (r) {
          UI.chk.banner = { ok: true, text: "检票成功 · " + r.passengerName + " · " + r.seatLabel + "座" };
          UI.chk.results = []; UI.chk.code = "";
          refresh();
          setTimeout(function () { var i = $("chk-code"); if (i) i.focus(); }, 50);
        });
    },
    recSetSched: function (v) { UI.rec.schedId = Number(v); UI.rec.page = 1; render(); },
    recSetDate: function (v) {
      // 切日期时清掉班次选择，避免班次与日期冲突导致空列表
      UI.rec.date = v || "";
      UI.rec.schedId = 0;
      UI.rec.page = 1;
      render();
    },
    recSetPage: function (p) { UI.rec.page = p; render(); },
    /* 管理：航线 */
    routesSetQ: function (v) { UI.routes.q = v; UI.routes.page = 1; pendingFocus = 'routes-q'; render(); },
    routesSetPage: function (p) { UI.routes.page = p; render(); },
    openRouteEdit: function (id) {
      var r = null;
      if (id) S.data.routes.forEach(function (x) { if (x.id === id) r = x; });
      UI.editRoute = r ? { id: r.id, name: r.name, fromPort: r.fromPort, toPort: r.toPort, durationMin: r.durationMin, description: r.description }
        : { id: null, name: "", fromPort: "", toPort: "", durationMin: 60, description: "" };
      render();
    },
    saveRoute: function () {
      var e = UI.editRoute;
      act(function () {
        return store.saveRoute(tok(), { id: e.id, name: val("re-name").trim(), fromPort: val("re-from").trim(), toPort: val("re-to").trim(), durationMin: Number(val("re-dur")) || 60, description: val("re-desc") });
      }, function () { closeModal(); toast("已保存"); refresh(); });
    },
    openRouteDel: function (id) { UI.delRoute = id; render(); },
    doDelRoute: function () {
      act(function () { return store.deleteRoute(tok(), { id: UI.delRoute }); },
        function () { closeModal(); toast("已删除"); refresh(); });
    },
    /* 管理：船舶 */
    shipsSetQ: function (v) { UI.ships.q = v; UI.ships.page = 1; pendingFocus = 'ships-q'; render(); },
    shipsSetPage: function (p) { UI.ships.page = p; render(); },
    openShipEdit: function (id) {
      var s = null;
      if (id) S.data.ships.forEach(function (x) { if (x.id === id) s = x; });
      UI.editShip = s ? { id: s.id, name: s.name, seatCount: s.seatCount, type: s.type, description: s.description }
        : { id: null, name: "", seatCount: 100, type: "普通船", description: "" };
      render();
    },
    saveShip: function () {
      var e = UI.editShip;
      act(function () {
        return store.saveShip(tok(), { id: e.id, name: val("se-name").trim(), seatCount: Number(val("se-count")) || 100, type: val("se-type"), description: val("se-desc") });
      }, function () { closeModal(); toast("已保存"); refresh(); });
    },
    openShipDel: function (id) { UI.delShip = id; render(); },
    doDelShip: function () {
      act(function () { return store.deleteShip(tok(), { id: UI.delShip }); },
        function () { closeModal(); toast("已删除"); refresh(); });
    },
    /* 管理：班次 */
    schedSet: function (k, v) {
      UI.sched[k] = k === "routeId" || k === "shipId" ? Number(v) : v;
      UI.sched.page = 1; render();
    },
    schedSetPage: function (p) { UI.sched.page = p; render(); },
    openSchedDetail: function (id) { UI.detailSchedId = id; render(); },
    openSchedEdit: function (id) {
      var s = null;
      if (id) S.data.schedules.forEach(function (x) { if (x.id === id) s = x; });
      UI.editSched = s
        ? { id: s.id, routeId: s.routeId, shipId: s.shipId, departLocal: toLocalInput(s.departAt), price: s.priceCents / 100, status: s.status === "draft" ? "draft" : "selling" }
        : { id: null, routeId: S.data.routes[0] ? S.data.routes[0].id : 0, shipId: S.data.ships[0] ? S.data.ships[0].id : 0, departLocal: toLocalInput(Date.now() + 86400000), price: 80, status: "selling" };
      render();
    },
    schedEditRoute: function (v) {
      // 先把已填的表单值存回，再重渲染（否则改航线会丢已填时间/票价）
      UI.editSched.departLocal = val("sc-depart");
      UI.editSched.price = Number(val("sc-price")) || 0;
      UI.editSched.status = val("sc-status");
      UI.editSched.shipId = Number(val("sc-ship"));
      UI.editSched.routeId = Number(v);
      render();
    },
    saveSched: function () {
      var e = UI.editSched;
      var departLocal = val("sc-depart");
      if (!departLocal) { toast("请填写发船时间", false); return; }
      act(function () {
        return store.saveSchedule(tok(), {
          id: e.id, routeId: Number(val("sc-route")), shipId: Number(val("sc-ship")),
          departAt: new Date(departLocal).getTime(), priceCents: Math.round(Number(val("sc-price")) * 100), status: val("sc-status"),
        });
      }, function () { closeModal(); toast("已保存"); refresh(); });
    },
    publishSched: function (id) {
      act(function () { return store.publishSchedule(tok(), { id: id }); }, function () { toast("已发布"); refresh(); });
    },
    openSchedCancel: function (id) { UI.cancelSched = id; render(); },
    doCancelSched: function () {
      act(function () { return store.cancelSchedule(tok(), { id: UI.cancelSched }); },
        function (r) { closeModal(); toast("班次已取消，自动退票 " + r.refundedOrders + " 单 · " + money(r.refundCents)); refresh(); });
    },
    openBatch: function () {
      UI.batch = { routeId: S.data.routes[0] ? S.data.routes[0].id : 0, shipId: S.data.ships[0] ? S.data.ships[0].id : 0, startDate: todayKey(), endDate: todayKey(), times: "08:00,14:00", price: 80 };
      render();
    },
    doBatch: function () {
      act(function () {
        return store.batchSchedules(tok(), {
          routeId: Number(val("ba-route")), shipId: Number(val("ba-ship")),
          startDate: val("ba-start"), endDate: val("ba-end"),
          times: val("ba-times").split(/[,，\s]+/).filter(Boolean),
          priceCents: Math.round(Number(val("ba-price")) * 100),
          tzOffsetMinutes: new Date().getTimezoneOffset(),
        });
      }, function (r) { closeModal(); toast("已生成 " + r.created + " 个班次" + (r.skipped ? "，跳过冲突 " + r.skipped + " 个" : "")); refresh(); });
    },
    /* 管理：用户 */
    usersSetQ: function (v) { UI.users.q = v; UI.users.page = 1; pendingFocus = 'users-q'; render(); },
    usersSetRole: function (v) { UI.users.role = v; UI.users.page = 1; render(); },
    usersSetPage: function (p) { UI.users.page = p; render(); },
    openUserEdit: function (id) {
      var u = null;
      if (id) S.data.users.forEach(function (x) { if (x.id === id) u = x; });
      UI.editUser = u
        ? { id: u.id, username: u.username, password: "", name: u.name, phone: u.phone, idCard: u.idCard, role: u.role }
        : { id: null, username: "", password: "", name: "", phone: "", idCard: "", role: "seller" };
      render();
    },
    saveUser: function () {
      var e = UI.editUser;
      act(function () {
        return store.saveUser(tok(), {
          id: e.id, username: val("us-username").trim(), password: val("us-password"),
          name: val("us-name").trim(), phone: val("us-phone").trim(), idCard: val("us-idcard").trim(), role: val("us-role"),
        });
      }, function () { closeModal(); toast("已保存"); refresh(); });
    },
    toggleUserStatus: function (id, status) {
      act(function () { return store.setUserStatus(tok(), { id: id, status: status }); }, function () { toast("已更新"); refresh(); });
    },
    /* 管理：订单 */
    ordSet: function (k, v) { UI.ord[k] = v; UI.ord.page = 1; if (k === 'q') pendingFocus = 'ord-q'; render(); },
    ordSetPage: function (p) { UI.ord.page = p; render(); },
    /* 管理：统计 */
    setStatsTab: function (t) { UI.statsTab = t; render(); },
    exportCsv: function () { exportCsv(S.data); },
  };
  window.App = App;

  /* ---------------- 启动 ---------------- */
  function boot() {
    try { store.bootstrap(); } catch (e) {}
    S.ready = true;
    try {
      var raw = localStorage.getItem("ferry-user");
      var token = localStorage.getItem("ferry-token");
      if (raw && token) {
        S.user = JSON.parse(raw); S.token = token;
        S.view = S.user.role === "admin" ? "overview" : S.user.role === "seller" ? "checkin" : "home";
      }
    } catch (e) { S.user = null; S.token = ""; }
    if (S.user) { try { S.data = store.getState(tok()); } catch (e) { S.data = null; } }
    render();
    // 售票员键盘快捷键：F2 售票、F3 检票
    window.addEventListener("keydown", function (e) {
      if (!S.user || S.user.role !== "seller") return;
      if (e.key === "F2") { e.preventDefault(); App.setView("sell"); }
      if (e.key === "F3") { e.preventDefault(); App.setView("checkin"); }
    });
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot);
  else boot();
})();
