/* 码头管理系统 · 本地数据层
 * 与原版 23 个服务端动作 1:1 对应（login / register / bootstrap / getState /
 * createOrder / payOrder / cancelOrder / refundOrder / changeOrder /
 * lookupTicket / checkin / saveRoute / deleteRoute / saveShip / deleteShip /
 * saveSchedule / publishSchedule / batchSchedules / cancelSchedule /
 * saveUser / setUserStatus / updateProfile / changePassword）。
 * 数据存 localStorage（键 ferry-db-v1），无服务端、无构建。
 * 同步 SHA-256（与原版一致：SHA-256("ferry:" + 密码)），浏览器与 Node 通用。
 */
(function (root) {
  "use strict";

  /* ---------- SHA-256（同步实现） ---------- */
  var K = [
    0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
    0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
    0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
    0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
    0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
    0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
    0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
    0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
  ];
  function rotr(x, n) { return (x >>> n) | (x << (32 - n)); }
  function sha256Hex(str) {
    var bytes = [];
    for (var i = 0; i < str.length; i++) {
      var c = str.charCodeAt(i);
      if (c < 0x80) bytes.push(c);
      else if (c < 0x800) { bytes.push(0xc0 | (c >> 6), 0x80 | (c & 0x3f)); }
      else if (c < 0x10000) { bytes.push(0xe0 | (c >> 12), 0x80 | ((c >> 6) & 0x3f), 0x80 | (c & 0x3f)); }
      else { bytes.push(0xf0 | (c >> 18), 0x80 | ((c >> 12) & 0x3f), 0x80 | ((c >> 6) & 0x3f), 0x80 | (c & 0x3f)); }
    }
    var bitLen = bytes.length * 8;
    bytes.push(0x80);
    while (bytes.length % 64 !== 56) bytes.push(0);
    for (var b = 7; b >= 0; b--) bytes.push((bitLen / Math.pow(2, b * 8)) & 0xff);
    var H = [0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19];
    var W = new Array(64);
    for (var off = 0; off < bytes.length; off += 64) {
      for (var t = 0; t < 16; t++) {
        W[t] = (bytes[off + t * 4] << 24) | (bytes[off + t * 4 + 1] << 16) | (bytes[off + t * 4 + 2] << 8) | bytes[off + t * 4 + 3];
      }
      for (t = 16; t < 64; t++) {
        var s0 = rotr(W[t - 15], 7) ^ rotr(W[t - 15], 18) ^ (W[t - 15] >>> 3);
        var s1 = rotr(W[t - 2], 17) ^ rotr(W[t - 2], 19) ^ (W[t - 2] >>> 10);
        W[t] = (W[t - 16] + s0 + W[t - 7] + s1) | 0;
      }
      var a = H[0], bb = H[1], cc = H[2], d = H[3], e = H[4], f = H[5], g = H[6], h = H[7];
      for (t = 0; t < 64; t++) {
        var S1 = rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25);
        var ch = (e & f) ^ (~e & g);
        var t1 = (h + S1 + ch + K[t] + W[t]) | 0;
        var S0 = rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22);
        var maj = (a & bb) ^ (a & cc) ^ (bb & cc);
        var t2 = (S0 + maj) | 0;
        h = g; g = f; f = e; e = (d + t1) | 0; d = cc; cc = bb; bb = a; a = (t1 + t2) | 0;
      }
      H[0] = (H[0] + a) | 0; H[1] = (H[1] + bb) | 0; H[2] = (H[2] + cc) | 0; H[3] = (H[3] + d) | 0;
      H[4] = (H[4] + e) | 0; H[5] = (H[5] + f) | 0; H[6] = (H[6] + g) | 0; H[7] = (H[7] + h) | 0;
    }
    var out = "";
    for (var j = 0; j < 8; j++) {
      for (var k = 3; k >= 0; k--) out += ((H[j] >>> (k * 8)) & 0xff).toString(16).padStart(2, "0");
    }
    return out;
  }
  function hashPw(pw) { return sha256Hex("ferry:" + pw); }

  /* ---------- 持久化 ---------- */
  var DB_KEY = "ferry-db-v1";
  var storage = null;
  try { storage = (typeof localStorage !== "undefined") ? localStorage : null; } catch (e) { storage = null; }
  var memFallback = null;
  function loadDb() {
    var raw = null;
    try { raw = storage ? storage.getItem(DB_KEY) : memFallback; } catch (e) { raw = null; }
    if (!raw) return null;
    try { return JSON.parse(raw); } catch (e) { return null; }
  }
  function saveDb(db) {
    var raw = JSON.stringify(db);
    try {
      if (storage) storage.setItem(DB_KEY, raw);
      else memFallback = raw;
    } catch (e) { memFallback = raw; }
  }
  function resetDb() {
    try { if (storage) storage.removeItem(DB_KEY); } catch (e) {}
    memFallback = null;
  }

  /* ---------- 工具 ---------- */
  function seatLabels(count) {
    var out = [];
    for (var i = 0; i < count; i++) out.push(String.fromCharCode(65 + Math.floor(i / 10)) + ((i % 10) + 1));
    return out;
  }
  var phoneOk = function (s) { return /^1\d{10}$/.test(s || ""); };
  var idOk = function (s) { return /^\d{17}[\dXx]$/.test(s || ""); };
  function pad(n) { return String(n).padStart(2, "0"); }
  function codeNo(prefix) {
    var d = new Date();
    var rand = String(Math.floor(Math.random() * 100000000)).padStart(8, "0");
    return prefix + d.getFullYear() + pad(d.getMonth() + 1) + pad(d.getDate()) + pad(d.getHours()) + pad(d.getMinutes()) + pad(d.getSeconds()) + rand;
  }
  function uid() {
    return Math.random().toString(36).slice(2) + Date.now().toString(36) + Math.random().toString(36).slice(2);
  }
  function pubUser(u) {
    return { id: u.id, username: u.username, name: u.name, phone: u.phone, idCard: u.idCard, role: u.role, status: u.status, createdAt: u.createdAt };
  }

  /* ---------- store ---------- */
  function Store() { this.db = loadDb(); }

  Store.prototype._save = function () { saveDb(this.db); };

  Store.prototype._db = function () {
    if (!this.db) { this.db = root.FerrySeed.buildSeed(); this._save(); }
    return this.db;
  };

  Store.prototype.bootstrap = function () {
    var db = this._db();
    // 已有数据时，保证未来仍有可售班次（与原版 seed 的补班逻辑一致）
    var now = Date.now();
    var hasFuture = db.schedules.some(function (s) { return s.status === "selling" && s.departAt > now + 2 * 3600000; });
    if (!hasFuture && db.routes.length >= 4 && db.ships.length >= 4) {
      var rows = root.FerrySeed.buildFutureSchedules(db, 7);
      for (var i = 0; i < rows.length; i++) {
        rows[i].id = db.seq.schedule++;
        db.schedules.push(rows[i]);
      }
      this._save();
    }
    return { ok: true };
  };

  Store.prototype._actor = function (db, token) {
    var sess = null;
    for (var i = 0; i < db.sessions.length; i++) if (db.sessions[i].token === token) { sess = db.sessions[i]; break; }
    if (!sess || sess.expiresAt < Date.now()) throw new Error("登录状态已失效，请重新登录");
    var u = null;
    for (var j = 0; j < db.users.length; j++) if (db.users[j].id === sess.userId) { u = db.users[j]; break; }
    if (!u) throw new Error("登录状态已失效，请重新登录");
    if (u.status === "disabled") throw new Error("账号已被禁用");
    return u;
  };
  Store.prototype._issueSession = function (db, userId) {
    var token = uid() + "." + uid();
    var now = Date.now();
    db.sessions.push({ token: token, userId: userId, createdAt: now, expiresAt: now + 7 * 86400000 });
    return token;
  };
  function requireRole(u, roles) {
    if (roles.indexOf(u.role) === -1) throw new Error("无权限执行此操作");
  }
  Store.prototype._expirePending = function (db) {
    var now = Date.now();
    for (var i = 0; i < db.orders.length; i++) {
      var o = db.orders[i];
      if (o.status === "pending" && o.expireAt && o.expireAt < now) {
        o.status = "cancelled";
        for (var j = 0; j < db.tickets.length; j++) if (db.tickets[j].orderId === o.id) db.tickets[j].status = "cancelled";
      }
    }
  };

  /* ---------- login / register ---------- */
  Store.prototype.login = function (username, password) {
    var db = this._db();
    var u = null;
    for (var i = 0; i < db.users.length; i++) if (db.users[i].username === username) { u = db.users[i]; break; }
    if (!u) throw new Error("用户名或密码错误");
    if (u.lockedUntil && u.lockedUntil > Date.now()) {
      throw new Error("账号已锁定，请 " + Math.ceil((u.lockedUntil - Date.now()) / 60000) + " 分钟后再试");
    }
    if (u.passwordHash !== hashPw(password)) {
      var fails = (u.failCount || 0) + 1;
      u.failCount = fails;
      if (fails >= 5) u.lockedUntil = Date.now() + 10 * 60000;
      this._save();
      throw new Error(fails >= 5 ? "密码错误次数过多，账号已锁定 10 分钟" : "用户名或密码错误");
    }
    if (u.status === "disabled") throw new Error("账号已被禁用，请联系管理员");
    u.failCount = 0; u.lockedUntil = null;
    var token = this._issueSession(db, u.id);
    this._save();
    return { user: pubUser(u), token: token };
  };

  Store.prototype.register = function (args) {
    var db = this._db();
    if (!phoneOk(args.phone)) throw new Error("手机号须为 11 位数字");
    if (!idOk(args.idCard)) throw new Error("身份证号须为 18 位");
    for (var i = 0; i < db.users.length; i++) if (db.users[i].username === args.username) throw new Error("用户名已被占用");
    var u = {
      id: db.seq.user++, username: args.username, passwordHash: hashPw(args.password),
      name: args.name, phone: args.phone, idCard: args.idCard, role: "passenger",
      status: "active", failCount: 0, lockedUntil: null, createdAt: Date.now(),
    };
    db.users.push(u);
    var token = this._issueSession(db, u.id);
    this._save();
    return { user: pubUser(u), token: token };
  };

  /* ---------- getState ---------- */
  Store.prototype.getState = function (token) {
    var db = this._db();
    this._expirePending(db);
    var me = this._actor(db, token);
    var allUsers = db.users.slice().sort(function (a, b) { return a.id - b.id; });
    var routes = db.routes.slice().sort(function (a, b) { return a.id - b.id; });
    var ships = db.ships.slice().sort(function (a, b) { return a.id - b.id; });
    var schedules = db.schedules.slice().sort(function (a, b) { return a.departAt - b.departAt; });
    var orders = db.orders.slice().sort(function (a, b) { return b.createdAt - a.createdAt; });
    var tickets = db.tickets.slice().sort(function (a, b) { return a.id - b.id; });
    var checkins = db.checkins.slice().sort(function (a, b) { return b.checkedAt - a.checkedAt; });
    var logs = db.logs.slice().sort(function (a, b) { return b.createdAt - a.createdAt; });
    var visibleOrders = me.role === "admin" ? orders
      : me.role === "seller" ? orders.filter(function (o) { return o.sellerId === me.id || o.userId === me.id; })
      : orders.filter(function (o) { return o.userId === me.id; });
    var visibleIds = {};
    visibleOrders.forEach(function (o) { visibleIds[o.id] = true; });
    var visibleTickets = tickets.filter(function (t) { return visibleIds[t.orderId]; });
    var staff = me.role !== "passenger";
    var usersOut = (me.role === "admin" ? allUsers : allUsers.filter(function (u) { return u.id === me.id || u.role === "seller"; }))
      .map(function (u) {
        var p = pubUser(u);
        if (me.role !== "admin" && u.id !== me.id) { p.phone = ""; p.idCard = ""; }
        return p;
      });
    var occupied = tickets
      .filter(function (t) { return t.status === "sold" || t.status === "checked" || t.status === "locked"; })
      .map(function (t) { return { scheduleId: t.scheduleId, seatLabel: t.seatLabel, state: t.status === "locked" ? "locked" : "sold" }; });
    this._save();
    return {
      me: pubUser(me),
      users: usersOut,
      routes: routes, ships: ships, schedules: schedules,
      orders: visibleOrders, tickets: visibleTickets,
      occupied: occupied,
      checkins: staff ? checkins : [],
      logs: me.role === "passenger" ? logs.filter(function (l) { return l.orderId != null && visibleIds[l.orderId]; }) : logs,
      allTickets: staff ? tickets.map(function (t) {
        return { id: t.id, scheduleId: t.scheduleId, orderId: t.orderId, status: t.status, priceCents: t.priceCents, passengerName: t.passengerName, seatLabel: t.seatLabel, ticketNo: t.ticketNo, checkedAt: t.checkedAt, checkerId: t.checkerId };
      }) : [],
      allOrders: staff ? orders.map(function (o) {
        return { id: o.id, orderNo: o.orderNo, userId: o.userId, sellerId: o.sellerId, scheduleId: o.scheduleId, totalCents: o.totalCents, status: o.status, createdAt: o.createdAt, paidAt: o.paidAt };
      }) : [],
    };
  };

  /* ---------- 个人中心 ---------- */
  Store.prototype.updateProfile = function (token, args) {
    var db = this._db();
    var me = this._actor(db, token);
    if (!phoneOk(args.phone)) throw new Error("手机号须为 11 位数字");
    me.name = args.name; me.phone = args.phone;
    this._save();
    return { ok: true };
  };

  Store.prototype.changePassword = function (token, args) {
    var db = this._db();
    var me = this._actor(db, token);
    if (me.passwordHash !== hashPw(args.oldPassword)) throw new Error("原密码错误");
    me.passwordHash = hashPw(args.newPassword);
    this._save();
    return { ok: true };
  };

  /* ---------- 用户管理 ---------- */
  Store.prototype.saveUser = function (token, args) {
    var db = this._db();
    requireRole(this._actor(db, token), ["admin"]);
    if (args.phone && !phoneOk(args.phone)) throw new Error("手机号须为 11 位数字");
    if (args.idCard && !idOk(args.idCard)) throw new Error("身份证号须为 18 位");
    for (var i = 0; i < db.users.length; i++) {
      if (db.users[i].username === args.username && db.users[i].id !== args.id) throw new Error("用户名已被占用");
    }
    if (args.id) {
      var u = null;
      for (var j = 0; j < db.users.length; j++) if (db.users[j].id === args.id) { u = db.users[j]; break; }
      if (!u) throw new Error("用户不存在");
      u.username = args.username; u.name = args.name; u.phone = args.phone; u.idCard = args.idCard; u.role = args.role;
      if (args.password) {
        if (args.password.length < 6) throw new Error("密码至少 6 位");
        u.passwordHash = hashPw(args.password);
      }
    } else {
      if (!args.password || args.password.length < 6) throw new Error("密码至少 6 位");
      db.users.push({
        id: db.seq.user++, username: args.username, passwordHash: hashPw(args.password),
        name: args.name, phone: args.phone, idCard: args.idCard, role: args.role,
        status: "active", failCount: 0, lockedUntil: null, createdAt: Date.now(),
      });
    }
    this._save();
    return { ok: true };
  };

  Store.prototype.setUserStatus = function (token, args) {
    var db = this._db();
    var me = this._actor(db, token);
    requireRole(me, ["admin"]);
    if (args.id === me.id) throw new Error("不能禁用自己的账号");
    var u = null;
    for (var i = 0; i < db.users.length; i++) if (db.users[i].id === args.id) { u = db.users[i]; break; }
    if (!u) throw new Error("用户不存在");
    u.status = args.status;
    this._save();
    return { ok: true };
  };

  /* ---------- 航线 / 船舶 ---------- */
  Store.prototype.saveRoute = function (token, args) {
    var db = this._db();
    requireRole(this._actor(db, token), ["admin"]);
    if (args.fromPort === args.toPort) throw new Error("出发港口与到达港口不能相同");
    if (args.id) {
      var r = null;
      for (var i = 0; i < db.routes.length; i++) if (db.routes[i].id === args.id) { r = db.routes[i]; break; }
      if (!r) throw new Error("航线不存在");
      r.name = args.name; r.fromPort = args.fromPort; r.toPort = args.toPort; r.durationMin = args.durationMin; r.description = args.description;
    } else {
      db.routes.push({ id: db.seq.route++, name: args.name, fromPort: args.fromPort, toPort: args.toPort, durationMin: args.durationMin, description: args.description });
    }
    this._save();
    return { ok: true };
  };

  Store.prototype.deleteRoute = function (token, args) {
    var db = this._db();
    requireRole(this._actor(db, token), ["admin"]);
    var now = Date.now();
    for (var i = 0; i < db.schedules.length; i++) {
      var s = db.schedules[i];
      if (s.routeId === args.id && s.status !== "cancelled" && s.departAt > now) throw new Error("该航线下有未完成班次，不能删除");
    }
    db.routes = db.routes.filter(function (r) { return r.id !== args.id; });
    this._save();
    return { ok: true };
  };

  Store.prototype.saveShip = function (token, args) {
    var db = this._db();
    requireRole(this._actor(db, token), ["admin"]);
    if (args.id) {
      var s = null;
      for (var i = 0; i < db.ships.length; i++) if (db.ships[i].id === args.id) { s = db.ships[i]; break; }
      if (!s) throw new Error("船舶不存在");
      s.name = args.name; s.seatCount = args.seatCount; s.type = args.type; s.description = args.description;
    } else {
      db.ships.push({ id: db.seq.ship++, name: args.name, seatCount: args.seatCount, type: args.type, description: args.description });
    }
    this._save();
    return { ok: true };
  };

  Store.prototype.deleteShip = function (token, args) {
    var db = this._db();
    requireRole(this._actor(db, token), ["admin"]);
    var now = Date.now();
    for (var i = 0; i < db.schedules.length; i++) {
      var s = db.schedules[i];
      if (s.shipId === args.id && s.status !== "cancelled" && s.departAt > now) throw new Error("该船舶有未完成班次，不能删除");
    }
    db.ships = db.ships.filter(function (x) { return x.id !== args.id; });
    this._save();
    return { ok: true };
  };

  /* ---------- 班次 ---------- */
  Store.prototype._findRoute = function (db, id) {
    for (var i = 0; i < db.routes.length; i++) if (db.routes[i].id === id) return db.routes[i];
    return null;
  };
  Store.prototype._findShip = function (db, id) {
    for (var i = 0; i < db.ships.length; i++) if (db.ships[i].id === id) return db.ships[i];
    return null;
  };
  Store.prototype._findSchedule = function (db, id) {
    for (var i = 0; i < db.schedules.length; i++) if (db.schedules[i].id === id) return db.schedules[i];
    return null;
  };
  Store.prototype._findOrder = function (db, id) {
    for (var i = 0; i < db.orders.length; i++) if (db.orders[i].id === id) return db.orders[i];
    return null;
  };

  Store.prototype.saveSchedule = function (token, args) {
    var db = this._db();
    requireRole(this._actor(db, token), ["admin"]);
    var route = this._findRoute(db, args.routeId);
    if (!route) throw new Error("航线不存在");
    var arriveAt = args.departAt + route.durationMin * 60000;
    for (var i = 0; i < db.schedules.length; i++) {
      var s = db.schedules[i];
      if (s.id !== args.id && s.shipId === args.shipId && s.status !== "cancelled" && args.departAt < s.arriveAt && arriveAt > s.departAt) {
        throw new Error("该船舶在此时段已有班次，时间冲突");
      }
    }
    if (args.id) {
      var old = this._findSchedule(db, args.id);
      if (!old) throw new Error("班次不存在");
      if (old.status === "cancelled") throw new Error("已取消班次不能编辑");
      if (old.departAt <= Date.now()) throw new Error("班次已发船，不能修改");
      old.routeId = args.routeId; old.shipId = args.shipId; old.departAt = args.departAt;
      old.arriveAt = arriveAt; old.priceCents = args.priceCents; old.status = args.status;
    } else {
      db.schedules.push({ id: db.seq.schedule++, routeId: args.routeId, shipId: args.shipId, departAt: args.departAt, arriveAt: arriveAt, priceCents: args.priceCents, status: args.status });
    }
    this._save();
    return { ok: true };
  };

  Store.prototype.batchSchedules = function (token, args) {
    var db = this._db();
    requireRole(this._actor(db, token), ["admin"]);
    var route = this._findRoute(db, args.routeId);
    if (!route) throw new Error("航线不存在");
    var start = new Date(args.startDate + "T00:00:00Z").getTime();
    var end = new Date(args.endDate + "T00:00:00Z").getTime();
    if (isNaN(start) || isNaN(end) || end < start) throw new Error("日期范围不正确");
    if ((end - start) / 86400000 > 61) throw new Error("日期范围最多 62 天");
    var existing = db.schedules.filter(function (s) { return s.shipId === args.shipId; });
    var rows = [];
    var skipped = 0;
    for (var day = start; day <= end; day += 86400000) {
      for (var k = 0; k < args.times.length; k++) {
        var parts = args.times[k].split(":");
        var h = Number(parts[0] || 8), m = Number(parts[1] || 0);
        var depart = day + (h * 60 + m) * 60000 + (args.tzOffsetMinutes || 0) * 60000;
        var arrive = depart + route.durationMin * 60000;
        var conflict = existing.some(function (s) { return s.status !== "cancelled" && depart < s.arriveAt && arrive > s.departAt; })
          || rows.some(function (r) { return depart < r.arriveAt && arrive > r.departAt; });
        if (conflict) { skipped += 1; continue; }
        rows.push({ routeId: args.routeId, shipId: args.shipId, departAt: depart, arriveAt: arrive, priceCents: args.priceCents, status: "selling" });
      }
    }
    for (var j = 0; j < rows.length; j++) { rows[j].id = db.seq.schedule++; db.schedules.push(rows[j]); }
    this._save();
    return { created: rows.length, skipped: skipped };
  };

  Store.prototype.publishSchedule = function (token, args) {
    var db = this._db();
    requireRole(this._actor(db, token), ["admin"]);
    var s = this._findSchedule(db, args.id);
    if (!s) throw new Error("班次不存在");
    s.status = "selling";
    this._save();
    return { ok: true };
  };

  Store.prototype.cancelSchedule = function (token, args) {
    var db = this._db();
    var me = this._actor(db, token);
    requireRole(me, ["admin"]);
    var s = this._findSchedule(db, args.id);
    if (!s) throw new Error("班次不存在");
    if (s.status === "cancelled") throw new Error("班次已取消");
    if (s.departAt <= Date.now()) throw new Error("班次已发船，不能取消");
    var refundedOrders = 0, refundCents = 0;
    for (var i = 0; i < db.orders.length; i++) {
      var o = db.orders[i];
      if (o.scheduleId !== args.id) continue;
      if (o.status === "paid") {
        o.status = "refunded";
        for (var j = 0; j < db.tickets.length; j++) if (db.tickets[j].orderId === o.id) db.tickets[j].status = "refunded";
        db.logs.push({ id: db.seq.log++, type: "refund", orderId: o.id, amountCents: o.totalCents, reason: "班次取消自动退票", operatorId: me.id, createdAt: Date.now() });
        refundedOrders += 1; refundCents += o.totalCents;
      } else if (o.status === "pending") {
        o.status = "cancelled";
        for (var k = 0; k < db.tickets.length; k++) if (db.tickets[k].orderId === o.id) db.tickets[k].status = "cancelled";
      }
    }
    s.status = "cancelled";
    this._save();
    return { refundedOrders: refundedOrders, refundCents: refundCents };
  };

  /* ---------- 订单 / 船票 ---------- */
  Store.prototype.createOrder = function (token, args) {
    var db = this._db();
    this._expirePending(db);
    var me = this._actor(db, token);
    if (args.seats.length !== args.passengers.length) throw new Error("座位与乘客信息数量不一致");
    if (new Set(args.seats).size !== args.seats.length) throw new Error("座位重复");
    for (var i = 0; i < args.passengers.length; i++) {
      var p = args.passengers[i];
      if (!idOk(p.idCard)) throw new Error("乘客 " + p.name + " 的身份证号须为 18 位");
      if (!phoneOk(p.phone)) throw new Error("乘客 " + p.name + " 的手机号须为 11 位数字");
    }
    if (new Set(args.passengers.map(function (x) { return x.idCard; })).size !== args.passengers.length) {
      throw new Error("同一身份证号同一班次只能购买一张票");
    }
    var s = this._findSchedule(db, args.scheduleId);
    if (!s) throw new Error("班次不存在");
    if (s.status !== "selling") throw new Error("该班次未在售票");
    if (s.departAt <= Date.now()) throw new Error("该班次已发船");
    var ship = this._findShip(db, s.shipId);
    var valid = {};
    seatLabels(ship ? ship.seatCount : 0).forEach(function (l) { valid[l] = true; });
    for (var a = 0; a < args.seats.length; a++) if (!valid[args.seats[a]]) throw new Error("座位 " + args.seats[a] + " 不存在");
    var active = db.tickets.filter(function (t) {
      return t.scheduleId === s.id && (t.status === "sold" || t.status === "checked" || t.status === "locked");
    });
    for (var b = 0; b < args.seats.length; b++) {
      var seat = args.seats[b];
      for (var c = 0; c < active.length; c++) if (active[c].seatLabel === seat) throw new Error("座位 " + seat + " 已被占用，请重新选座");
    }
    for (var d2 = 0; d2 < args.passengers.length; d2++) {
      var pp = args.passengers[d2];
      for (var e = 0; e < active.length; e++) {
        if (active[e].idCard === pp.idCard) throw new Error("乘客 " + pp.name + " 已购买本班次船票（" + active[e].seatLabel + "座），一人一班次限购一张；如需为他人购票，请修改乘客信息");
      }
    }
    var payNow = args.payNow && me.role !== "passenger";
    var now = Date.now();
    var total = s.priceCents * args.seats.length;
    var order = {
      id: db.seq.order++, orderNo: codeNo("DD"), userId: me.id,
      sellerId: me.role === "passenger" ? null : me.id,
      scheduleId: s.id, totalCents: total,
      status: payNow ? "paid" : "pending",
      createdAt: now, paidAt: payNow ? now : null,
      expireAt: payNow ? null : now + 15 * 60000,
    };
    db.orders.push(order);
    var ticketNos = [];
    for (var f = 0; f < args.seats.length; f++) {
      var no = codeNo("TK");
      ticketNos.push(no);
      var ps = args.passengers[f];
      db.tickets.push({
        id: db.seq.ticket++, ticketNo: no, orderId: order.id, scheduleId: s.id, seatLabel: args.seats[f],
        passengerName: ps.name, idCard: ps.idCard, phone: ps.phone,
        priceCents: s.priceCents, status: payNow ? "sold" : "locked",
        checkedAt: null, checkerId: null,
      });
    }
    this._save();
    return { orderId: order.id, orderNo: order.orderNo, totalCents: total, expireAt: order.expireAt, ticketNos: ticketNos };
  };

  Store.prototype.payOrder = function (token, args) {
    var db = this._db();
    this._expirePending(db);
    var me = this._actor(db, token);
    var o = this._findOrder(db, args.orderId);
    if (!o) throw new Error("订单不存在");
    if (me.role === "passenger" && o.userId !== me.id) throw new Error("无权限操作此订单");
    if (o.status !== "pending") throw new Error("订单状态不允许支付");
    o.status = "paid"; o.paidAt = Date.now(); o.expireAt = null;
    for (var i = 0; i < db.tickets.length; i++) if (db.tickets[i].orderId === o.id) db.tickets[i].status = "sold";
    this._save();
    return { ok: true };
  };

  Store.prototype.cancelOrder = function (token, args) {
    var db = this._db();
    var me = this._actor(db, token);
    var o = this._findOrder(db, args.orderId);
    if (!o) throw new Error("订单不存在");
    if (me.role === "passenger" && o.userId !== me.id) throw new Error("无权限操作此订单");
    if (o.status !== "pending") throw new Error("仅待支付订单可取消");
    o.status = "cancelled";
    for (var i = 0; i < db.tickets.length; i++) if (db.tickets[i].orderId === o.id) db.tickets[i].status = "cancelled";
    this._save();
    return { ok: true };
  };

  Store.prototype.refundOrder = function (token, args) {
    var db = this._db();
    var me = this._actor(db, token);
    var o = this._findOrder(db, args.orderId);
    if (!o) throw new Error("订单不存在");
    if (me.role === "passenger" && o.userId !== me.id) throw new Error("无权限操作此订单");
    if (me.role === "seller" && o.sellerId !== me.id && o.userId !== me.id) throw new Error("只能办理自己售出的订单退票");
    if (o.status !== "paid") throw new Error("仅已支付且未检票订单可退票");
    var s = this._findSchedule(db, o.scheduleId);
    if (!s || s.departAt <= Date.now()) throw new Error("已发船，不可退票");
    var full = s.departAt - Date.now() >= 2 * 3600000;
    var refund = full ? o.totalCents : Math.round(o.totalCents * 0.8);
    o.status = "refunded";
    for (var i = 0; i < db.tickets.length; i++) if (db.tickets[i].orderId === o.id) db.tickets[i].status = "refunded";
    db.logs.push({ id: db.seq.log++, type: "refund", orderId: o.id, amountCents: refund, reason: args.reason || "乘客退票", operatorId: me.id, createdAt: Date.now() });
    this._save();
    return { refundCents: refund, feeCents: o.totalCents - refund };
  };

  Store.prototype.changeOrder = function (token, args) {
    var db = this._db();
    this._expirePending(db);
    var me = this._actor(db, token);
    var o = this._findOrder(db, args.orderId);
    if (!o) throw new Error("订单不存在");
    if (me.role === "passenger" && o.userId !== me.id) throw new Error("无权限操作此订单");
    if (o.status !== "paid") throw new Error("仅已支付且未检票订单可改签");
    var oldS = this._findSchedule(db, o.scheduleId);
    if (!oldS || oldS.departAt - Date.now() < 3600000) throw new Error("发船前 1 小时内不可改签");
    var ns = this._findSchedule(db, args.newScheduleId);
    if (!ns) throw new Error("新班次不存在");
    if (ns.id === o.scheduleId) throw new Error("请选择不同的班次");
    if (ns.status !== "selling" || ns.departAt <= Date.now()) throw new Error("新班次不可售票");
    var oldTickets = db.tickets.filter(function (t) { return t.orderId === o.id; });
    if (args.seats.length !== oldTickets.length) throw new Error("需选择 " + oldTickets.length + " 个座位");
    var ship = this._findShip(db, ns.shipId);
    var valid = {};
    seatLabels(ship ? ship.seatCount : 0).forEach(function (l) { valid[l] = true; });
    var active = db.tickets.filter(function (t) {
      return t.scheduleId === ns.id && (t.status === "sold" || t.status === "checked" || t.status === "locked");
    });
    for (var i = 0; i < args.seats.length; i++) {
      var seat = args.seats[i];
      if (!valid[seat]) throw new Error("座位 " + seat + " 不存在");
      for (var j = 0; j < active.length; j++) if (active[j].seatLabel === seat) throw new Error("座位 " + seat + " 已被占用");
    }
    for (var k = 0; k < oldTickets.length; k++) {
      for (var m = 0; m < active.length; m++) if (active[m].idCard === oldTickets[k].idCard) throw new Error("该乘客已购买新班次船票");
    }
    var now = Date.now();
    var newTotal = ns.priceCents * args.seats.length;
    var no = {
      id: db.seq.order++, orderNo: codeNo("DD"), userId: o.userId, sellerId: o.sellerId,
      scheduleId: ns.id, totalCents: newTotal, status: "paid",
      createdAt: now, paidAt: now, expireAt: null,
    };
    db.orders.push(no);
    for (var n = 0; n < args.seats.length; n++) {
      var t = oldTickets[n];
      db.tickets.push({
        id: db.seq.ticket++, ticketNo: codeNo("TK"), orderId: no.id, scheduleId: ns.id, seatLabel: args.seats[n],
        passengerName: t.passengerName, idCard: t.idCard, phone: t.phone,
        priceCents: ns.priceCents, status: "sold", checkedAt: null, checkerId: null,
      });
    }
    o.status = "changed";
    for (var q = 0; q < db.tickets.length; q++) if (db.tickets[q].orderId === o.id) db.tickets[q].status = "cancelled";
    db.logs.push({ id: db.seq.log++, type: "change", orderId: o.id, amountCents: newTotal - o.totalCents, reason: "改签至订单 " + no.orderNo, operatorId: me.id, createdAt: now });
    this._save();
    return { newOrderNo: no.orderNo, diffCents: newTotal - o.totalCents };
  };

  /* ---------- 检票 ---------- */
  Store.prototype.lookupTicket = function (token, args) {
    var db = this._db();
    var me = this._actor(db, token);
    requireRole(me, ["admin", "seller"]);
    var rows = db.tickets.filter(function (t) { return t.ticketNo === args.code; });
    if (!rows.length) {
      var ord = null;
      for (var i = 0; i < db.orders.length; i++) if (db.orders[i].orderNo === args.code) { ord = db.orders[i]; break; }
      if (ord) rows = db.tickets.filter(function (t) { return t.orderId === ord.id; });
    }
    if (!rows.length) throw new Error("未找到该票号或订单号");
    var out = [];
    for (var j = 0; j < rows.length; j++) {
      var t = rows[j];
      var o = this._findOrder(db, t.orderId);
      var s = this._findSchedule(db, t.scheduleId);
      var valid = true, reason = "有效";
      if (t.status === "checked") { valid = false; reason = "已检票"; }
      else if (t.status === "refunded") { valid = false; reason = "已退票"; }
      else if (t.status === "cancelled") { valid = false; reason = "已取消"; }
      else if (t.status === "locked") { valid = false; reason = "待支付"; }
      else if (args.scheduleId && t.scheduleId !== args.scheduleId) { valid = false; reason = "非本次班次"; }
      else if (s && Date.now() > s.departAt + 30 * 60000) { valid = false; reason = "已过期"; }
      out.push({
        id: t.id, ticketNo: t.ticketNo, orderNo: o ? o.orderNo : "", scheduleId: t.scheduleId,
        seatLabel: t.seatLabel, passengerName: t.passengerName, idCard: t.idCard,
        status: t.status, valid: valid, reason: reason,
      });
    }
    return { tickets: out };
  };

  Store.prototype.checkin = function (token, args) {
    var db = this._db();
    var me = this._actor(db, token);
    requireRole(me, ["admin", "seller"]);
    var t = null;
    for (var i = 0; i < db.tickets.length; i++) if (db.tickets[i].id === args.ticketId) { t = db.tickets[i]; break; }
    if (!t) throw new Error("船票不存在");
    if (t.status === "checked") throw new Error("该票已检票");
    if (t.status === "refunded") throw new Error("该票已退票");
    if (t.status !== "sold") throw new Error("该票状态不允许检票");
    var s = this._findSchedule(db, t.scheduleId);
    if (s && Date.now() > s.departAt + 30 * 60000) throw new Error("该票已过期");
    var now = Date.now();
    t.status = "checked"; t.checkedAt = now; t.checkerId = me.id;
    db.checkins.push({ id: db.seq.checkin++, ticketId: t.id, checkerId: me.id, checkedAt: now });
    var siblings = db.tickets.filter(function (x) { return x.orderId === t.orderId; });
    if (siblings.every(function (x) { return x.id === t.id || x.status === "checked"; })) {
      var o = this._findOrder(db, t.orderId);
      if (o) o.status = "checked";
    }
    this._save();
    return { ok: true, passengerName: t.passengerName, seatLabel: t.seatLabel };
  };

  /* ---------- 测试 / 维护 ---------- */
  Store.reset = resetDb;
  Store.hashPw = hashPw;
  Store.seatLabels = seatLabels;

  root.FerryStore = Store;
  if (typeof module !== "undefined" && module.exports) module.exports = Store;
})(typeof window !== "undefined" ? window : globalThis);
