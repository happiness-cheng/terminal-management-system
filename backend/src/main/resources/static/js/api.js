/* 码头管理系统 · 前端数据层（接后端 /api）
 * 与旧版 js/store.js（FerryStore）完全相同的同步方法签名，
 * 内部用同步 XMLHttpRequest 调后端 API：token 放请求头 X-Token，
 * 业务错误 HTTP 400 返回 { message: "中文..." }，失败时抛 Error(后端 message)。
 * 不再用 localStorage 当数据库；登录 / 注册成功后 token 由 app.js 存 localStorage。
 * holdSeats 例外：app.js 调用时不传 token，从 localStorage 取（与 app.js 的 tok() 同一键）。
 */
(function (root) {
  "use strict";

  function Store() {}

  Store.prototype._req = function (method, path, token, body) {
    var xhr = new XMLHttpRequest();
    xhr.open(method, path, false); // 同步：保持与旧版 FerryStore 相同的同步调用方式
    if (token) xhr.setRequestHeader("X-Token", token);
    if (body !== undefined && body !== null) xhr.setRequestHeader("Content-Type", "application/json");
    try {
      xhr.send(body === undefined || body === null ? null : JSON.stringify(body));
    } catch (e) {
      throw new Error("网络异常，请检查后端服务是否启动");
    }
    var data = null;
    try { data = xhr.responseText ? JSON.parse(xhr.responseText) : null; } catch (e) { data = null; }
    if (xhr.status >= 200 && xhr.status < 300) return data;
    var msg = (data && data.message) || ("请求失败（HTTP " + xhr.status + "）");
    throw new Error(msg);
  };

  function clean(obj) {
    // 去掉 null / undefined / 空密码字段，后端约定 id? / password? 为可选
    var out = {};
    for (var k in obj) {
      if (!Object.prototype.hasOwnProperty.call(obj, k)) continue;
      var v = obj[k];
      if (v === null || v === undefined) continue;
      if (k === "password" && v === "") continue;
      out[k] = v;
    }
    return out;
  }

  /* ---------- login / register / bootstrap / getState ---------- */
  Store.prototype.login = function (username, password) {
    return this._req("POST", "/api/auth/login", null, { username: username, password: password });
  };
  Store.prototype.register = function (args) {
    return this._req("POST", "/api/auth/register", null, {
      username: args.username, password: args.password, name: args.name,
      phone: args.phone, idCard: args.idCard,
    });
  };
  Store.prototype.bootstrap = function () {
    return this._req("POST", "/api/auth/bootstrap", null, {});
  };
  Store.prototype.getState = function (token) {
    return this._req("GET", "/api/state", token);
  };

  /* ---------- 个人中心 ---------- */
  Store.prototype.updateProfile = function (token, args) {
    return this._req("POST", "/api/profile", token, { name: args.name, phone: args.phone });
  };
  Store.prototype.changePassword = function (token, args) {
    return this._req("POST", "/api/password", token, { oldPassword: args.oldPassword, newPassword: args.newPassword });
  };

  /* ---------- 用户管理 ---------- */
  Store.prototype.saveUser = function (token, args) {
    return this._req("POST", "/api/users", token, clean({
      id: args.id, username: args.username, password: args.password,
      name: args.name, phone: args.phone, idCard: args.idCard, role: args.role,
    }));
  };
  Store.prototype.setUserStatus = function (token, args) {
    return this._req("POST", "/api/users/" + args.id + "/status", token, { status: args.status });
  };

  /* ---------- 航线 / 船舶 ---------- */
  Store.prototype.saveRoute = function (token, args) {
    return this._req("POST", "/api/routes", token, clean({
      id: args.id, name: args.name, fromPort: args.fromPort, toPort: args.toPort,
      durationMin: args.durationMin, description: args.description,
    }));
  };
  Store.prototype.deleteRoute = function (token, args) {
    return this._req("DELETE", "/api/routes/" + args.id, token);
  };
  Store.prototype.saveShip = function (token, args) {
    return this._req("POST", "/api/ships", token, clean({
      id: args.id, name: args.name, seatCount: args.seatCount,
      type: args.type, description: args.description,
    }));
  };
  Store.prototype.deleteShip = function (token, args) {
    return this._req("DELETE", "/api/ships/" + args.id, token);
  };

  /* ---------- 班次 ---------- */
  Store.prototype.saveSchedule = function (token, args) {
    return this._req("POST", "/api/schedules", token, clean({
      id: args.id, routeId: args.routeId, shipId: args.shipId,
      departAt: args.departAt, priceCents: args.priceCents, status: args.status,
    }));
  };
  Store.prototype.deleteSchedule = function (token, args) {
    return this._req("DELETE", "/api/schedules/" + args.id, token);
  };
  Store.prototype.batchSchedules = function (token, args) {
    return this._req("POST", "/api/schedules/batch", token, {
      routeId: args.routeId, shipId: args.shipId, startDate: args.startDate,
      endDate: args.endDate, times: args.times, priceCents: args.priceCents,
      tzOffsetMinutes: args.tzOffsetMinutes,
    });
  };
  Store.prototype.publishSchedule = function (token, args) {
    return this._req("POST", "/api/schedules/" + args.id + "/publish", token, {});
  };
  Store.prototype.cancelSchedule = function (token, args) {
    return this._req("POST", "/api/schedules/" + args.id + "/cancel", token, {});
  };

  /* ---------- 座位预锁（选座步 -> 乘客信息步之前调用，5 分钟锁定） ---------- */
  Store.prototype.holdSeats = function (scheduleId, seats) {
    var token = "";
    try { token = localStorage.getItem("ferry-token") || ""; } catch (e) { token = ""; }
    return this._req("POST", "/api/seats/hold", token, { scheduleId: scheduleId, seats: seats });
  };

  /* ---------- 订单 / 船票 ---------- */
  Store.prototype.createOrder = function (token, args) {
    return this._req("POST", "/api/orders", token, {
      scheduleId: args.scheduleId, seats: args.seats,
      passengers: args.passengers, payNow: args.payNow,
    });
  };
  Store.prototype.payOrder = function (token, args) {
    return this._req("POST", "/api/orders/" + args.orderId + "/pay", token, {});
  };
  Store.prototype.cancelOrder = function (token, args) {
    return this._req("POST", "/api/orders/" + args.orderId + "/cancel", token, {});
  };
  Store.prototype.refundOrder = function (token, args) {
    return this._req("POST", "/api/orders/" + args.orderId + "/refund", token, { reason: args.reason });
  };
  Store.prototype.changeOrder = function (token, args) {
    return this._req("POST", "/api/orders/" + args.orderId + "/change", token, {
      newScheduleId: args.newScheduleId, seats: args.seats,
    });
  };

  /* ---------- 检票 ---------- */
  Store.prototype.lookupTicket = function (token, args) {
    var q = "?code=" + encodeURIComponent(args.code || "");
    if (args.scheduleId) q += "&scheduleId=" + encodeURIComponent(args.scheduleId);
    return this._req("GET", "/api/tickets/lookup" + q, token);
  };
  Store.prototype.checkin = function (token, args) {
    return this._req("POST", "/api/checkins", token, { ticketId: args.ticketId, scheduleId: args.scheduleId });
  };

  root.FerryStore = Store;
  if (typeof module !== "undefined" && module.exports) module.exports = Store;
})(typeof window !== "undefined" ? window : globalThis);
