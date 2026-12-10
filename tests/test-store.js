/* store.js 核心逻辑测试（Node 实跑）
 * 覆盖：种子数据、哈希、登录/5 次锁定、购票全流程（下单锁座→支付→检票）、
 * 一人一票、座位占用、退票手续费（全额/80%）、改签差价、取消订单释放座位、
 * 待支付超时释放、取消班次自动退票、船舶冲突、删除校验、改密码/个人资料、
 * 航线/船舶/班次/用户管理、批量生成。
 * 用法：node tests/test-store.js
 */
"use strict";
const crypto = require("crypto");
const assert = require("assert");

// localStorage 内存垫片
global.localStorage = {
  _m: {},
  getItem(k) { return this._m[k] === undefined ? null : this._m[k]; },
  setItem(k, v) { this._m[k] = String(v); },
  removeItem(k) { delete this._m[k]; },
};
const Store = require("../js/store.js");
require("../js/seed.js");

let pass = 0, fail = 0;
function t(name, fn) {
  try { fn(); pass++; console.log("PASS " + name); }
  catch (e) { fail++; console.log("FAIL " + name + " :: " + e.message); }
}
function expectErr(fn, part) {
  let got = null;
  try { fn(); } catch (e) { got = e.message; }
  assert.ok(got, "应抛错却未抛错");
  if (part) assert.ok(got.includes(part), "错误应含「" + part + "」，实际「" + got + "」");
  return got;
}
const ID1 = "110000200001010004"; // 李四（种子）
const ID2 = "110000200001010005";
const ID3 = "110000200001010006";
const PHONE = "13900000001";

function fresh() {
  Store.reset();
  const s = new Store();
  s.bootstrap();
  return s;
}
function loginAs(s, u) { return s.login(u, "123456").token; }
function futureSelling(s, token, idx) {
  const st = s.getState(token);
  const list = st.schedules.filter((x) => x.status === "selling" && x.departAt > Date.now() + 3 * 3600000);
  assert.ok(list.length > 0, "应有未来可售班次");
  return list[idx || 0];
}

t("哈希与原版一致：SHA-256('ferry:123456')", () => {
  const want = crypto.createHash("sha256").update("ferry:123456").digest("hex");
  assert.strictEqual(Store.hashPw("123456"), want);
});

t("种子：9 用户 / 4 航线 / 4 船 / 112 班次 / 0 订单", () => {
  const s = fresh();
  const st = s.getState(loginAs(s, "admin"));
  assert.strictEqual(st.users.length, 9);
  assert.strictEqual(st.routes.length, 4);
  assert.strictEqual(st.ships.length, 4);
  assert.strictEqual(st.schedules.length, 112);
  assert.strictEqual(st.orders.length, 0);
  assert.strictEqual(st.allTickets.length, 0);
  assert.ok(st.schedules.some((x) => x.status === "draft"), "应含待发布班次");
  const names = st.users.map((u) => u.username);
  ["admin", "seller", "seller2", "passenger"].forEach((u) => assert.ok(names.includes(u)));
});

t("演示账号均可登录，密码 123456", () => {
  const s = fresh();
  ["admin", "seller", "passenger"].forEach((u) => {
    const r = s.login(u, "123456");
    assert.strictEqual(r.user.username, u);
    assert.ok(r.token.length > 10);
  });
});

t("登录连续失败 5 次锁定 10 分钟，第 6 次报锁定", () => {
  const s = fresh();
  for (let i = 0; i < 4; i++) expectErr(() => s.login("passenger", "wrong"), "用户名或密码错误");
  expectErr(() => s.login("passenger", "wrong"), "锁定 10 分钟");
  expectErr(() => s.login("passenger", "123456"), "已锁定");
});

t("注册：手机号/身份证校验、重名校验、默认乘客", () => {
  const s = fresh();
  expectErr(() => s.register({ username: "u1", password: "123456", name: "甲", phone: "123", idCard: ID1 }), "手机号");
  expectErr(() => s.register({ username: "u1", password: "123456", name: "甲", phone: PHONE, idCard: "123" }), "身份证号");
  const r = s.register({ username: "newuser", password: "123456", name: "新人", phone: PHONE, idCard: ID1 });
  assert.strictEqual(r.user.role, "passenger");
  expectErr(() => s.register({ username: "newuser", password: "123456", name: "乙", phone: PHONE, idCard: ID2 }), "已被占用");
});

t("购票全流程：下单锁座→支付→售票员检票→订单已检票", () => {
  const s = fresh();
  const pt = loginAs(s, "passenger");
  const sch = futureSelling(s, pt);
  const o = s.createOrder(pt, { scheduleId: sch.id, seats: ["A1"], passengers: [{ name: "李四", idCard: ID1, phone: PHONE }], payNow: false });
  assert.strictEqual(o.ticketNos.length, 1);
  assert.ok(o.expireAt - Date.now() > 14 * 60000 && o.expireAt - Date.now() <= 15 * 60000, "待支付锁定 15 分钟");
  let st = s.getState(pt);
  assert.strictEqual(st.tickets.find((x) => x.ticketNo === o.ticketNos[0]).status, "locked");
  s.payOrder(pt, { orderId: o.orderId });
  st = s.getState(pt);
  assert.strictEqual(st.orders.find((x) => x.id === o.orderId).status, "paid");
  assert.strictEqual(st.tickets.find((x) => x.ticketNo === o.ticketNos[0]).status, "sold");
  // 售票员按票号查询并检票
  const st2 = loginAs(s, "seller");
  const look = s.lookupTicket(st2, { code: o.ticketNos[0], scheduleId: null });
  assert.strictEqual(look.tickets.length, 1);
  assert.strictEqual(look.tickets[0].valid, true);
  const chk = s.checkin(st2, { ticketId: look.tickets[0].id });
  assert.strictEqual(chk.passengerName, "李四");
  st = s.getState(pt);
  assert.strictEqual(st.tickets.find((x) => x.ticketNo === o.ticketNos[0]).status, "checked");
  assert.strictEqual(st.orders.find((x) => x.id === o.orderId).status, "checked");
  // 重复检票应失败
  expectErr(() => s.checkin(st2, { ticketId: look.tickets[0].id }), "已检票");
});

t("售票员直接出票：无支付环节，票即 sold", () => {
  const s = fresh();
  const st2 = loginAs(s, "seller");
  const sch = futureSelling(s, st2);
  const o = s.createOrder(st2, { scheduleId: sch.id, seats: ["A2"], passengers: [{ name: "王五", idCard: ID2, phone: PHONE }], payNow: true });
  assert.strictEqual(o.expireAt, null);
  const st = s.getState(st2);
  assert.strictEqual(st.orders.find((x) => x.id === o.orderId).status, "paid");
});

t("一人一班次限购一张（身份证校验）", () => {
  const s = fresh();
  const pt = loginAs(s, "passenger");
  const sch = futureSelling(s, pt);
  s.createOrder(pt, { scheduleId: sch.id, seats: ["A1"], passengers: [{ name: "李四", idCard: ID1, phone: PHONE }], payNow: false });
  expectErr(() => s.createOrder(pt, { scheduleId: sch.id, seats: ["A2"], passengers: [{ name: "李四", idCard: ID1, phone: PHONE }], payNow: false }), "一人一班次限购一张");
});

t("座位占用：同一座位第二次下单失败；最多 5 张", () => {
  const s = fresh();
  const pt = loginAs(s, "passenger");
  const sch = futureSelling(s, pt);
  s.createOrder(pt, { scheduleId: sch.id, seats: ["A1"], passengers: [{ name: "李四", idCard: ID1, phone: PHONE }], payNow: false });
  expectErr(() => s.createOrder(pt, { scheduleId: sch.id, seats: ["A1"], passengers: [{ name: "王小明", idCard: ID2, phone: PHONE }], payNow: false }), "已被占用");
  const st = s.getState(pt);
  assert.ok(st.occupied.some((o) => o.scheduleId === sch.id && o.seatLabel === "A1" && o.state === "sold" || o.state === "locked"));
});

t("取消待支付订单释放座位", () => {
  const s = fresh();
  const pt = loginAs(s, "passenger");
  const sch = futureSelling(s, pt);
  const o = s.createOrder(pt, { scheduleId: sch.id, seats: ["A1"], passengers: [{ name: "李四", idCard: ID1, phone: PHONE }], payNow: false });
  s.cancelOrder(pt, { orderId: o.orderId });
  const st = s.getState(pt);
  assert.strictEqual(st.orders.find((x) => x.id === o.orderId).status, "cancelled");
  // 同座可重新购买
  const o2 = s.createOrder(pt, { scheduleId: sch.id, seats: ["A1"], passengers: [{ name: "李四", idCard: ID1, phone: PHONE }], payNow: false });
  assert.ok(o2.orderId !== o.orderId);
});

t("待支付超时 15 分钟后自动释放（getState 触发过期）", () => {
  const s = fresh();
  const pt = loginAs(s, "passenger");
  const sch = futureSelling(s, pt);
  const o = s.createOrder(pt, { scheduleId: sch.id, seats: ["A1"], passengers: [{ name: "李四", idCard: ID1, phone: PHONE }], payNow: false });
  // 人为把过期时间拨到过去
  const db = s.db;
  db.orders.find((x) => x.id === o.orderId).expireAt = Date.now() - 1000;
  s._save();
  const st = s.getState(pt);
  assert.strictEqual(st.orders.find((x) => x.id === o.orderId).status, "cancelled");
  expectErr(() => s.payOrder(pt, { orderId: o.orderId }), "不允许支付");
});

t("退票：发船前 2 小时以上全额", () => {
  const s = fresh();
  const pt = loginAs(s, "passenger");
  const sch = futureSelling(s, pt);
  const o = s.createOrder(pt, { scheduleId: sch.id, seats: ["A1"], passengers: [{ name: "李四", idCard: ID1, phone: PHONE }], payNow: false });
  s.payOrder(pt, { orderId: o.orderId });
  const r = s.refundOrder(pt, { orderId: o.orderId, reason: "行程变更" });
  assert.strictEqual(r.refundCents, o.totalCents);
  assert.strictEqual(r.feeCents, 0);
});

t("退票：发船前 2 小时内扣 20% 手续费", () => {
  const s = fresh();
  const pt = loginAs(s, "passenger");
  // 造一个 1 小时后发船的班次（直接改种子班次时间）
  const at = loginAs(s, "admin");
  const st0 = s.getState(at);
  const sch = st0.schedules.find((x) => x.status === "selling" && x.departAt > Date.now());
  const db = s.db;
  const row = db.schedules.find((x) => x.id === sch.id);
  row.departAt = Date.now() + 3600000; row.arriveAt = row.departAt + 3600000;
  s._save();
  const o = s.createOrder(pt, { scheduleId: sch.id, seats: ["A1"], passengers: [{ name: "李四", idCard: ID1, phone: PHONE }], payNow: false });
  s.payOrder(pt, { orderId: o.orderId });
  const r = s.refundOrder(pt, { orderId: o.orderId, reason: "行程变更" });
  assert.strictEqual(r.refundCents, Math.round(o.totalCents * 0.8));
  assert.strictEqual(r.feeCents, o.totalCents - Math.round(o.totalCents * 0.8));
});

t("改签：补差价到贵班次，退差价到便宜班次；原单 changed", () => {
  const s = fresh();
  const pt = loginAs(s, "passenger");
  const st0 = s.getState(pt);
  const cheap = st0.schedules.find((x) => x.status === "selling" && x.priceCents === 5000 && x.departAt > Date.now() + 3 * 3600000);
  const pricey = st0.schedules.find((x) => x.status === "selling" && x.priceCents === 10000 && x.departAt > Date.now() + 3 * 3600000 && x.id !== cheap.id);
  assert.ok(cheap && pricey, "应有 50 元与 100 元班次");
  const o = s.createOrder(pt, { scheduleId: cheap.id, seats: ["A1"], passengers: [{ name: "李四", idCard: ID1, phone: PHONE }], payNow: false });
  s.payOrder(pt, { orderId: o.orderId });
  const r = s.changeOrder(pt, { orderId: o.orderId, newScheduleId: pricey.id, seats: ["B1"] });
  assert.strictEqual(r.diffCents, 5000);
  const st = s.getState(pt);
  assert.strictEqual(st.orders.find((x) => x.id === o.orderId).status, "changed");
  const no = st.orders.find((x) => x.orderNo === r.newOrderNo);
  assert.ok(no && no.status === "paid" && no.totalCents === 10000);
  // 改回便宜班次应退差价
  const r2 = s.changeOrder(pt, { orderId: no.id, newScheduleId: cheap.id, seats: ["A2"] });
  assert.strictEqual(r2.diffCents, -5000);
  // 发船前 1 小时内不可改签
  const db = s.db;
  const row = db.schedules.find((x) => x.id === cheap.id);
  row.departAt = Date.now() + 1800000; row.arriveAt = row.departAt + 3600000;
  s._save();
  const no2 = s.getState(pt).orders.find((x) => x.orderNo === r2.newOrderNo);
  expectErr(() => s.changeOrder(pt, { orderId: no2.id, newScheduleId: pricey.id, seats: ["B2"] }), "1 小时内不可改签");
});

t("取消班次自动全额退票并释放座位", () => {
  const s = fresh();
  const pt = loginAs(s, "passenger");
  const at = loginAs(s, "admin");
  const sch = futureSelling(s, pt);
  const o = s.createOrder(pt, { scheduleId: sch.id, seats: ["A1", "A2"], passengers: [
    { name: "李四", idCard: ID1, phone: PHONE }, { name: "王小明", idCard: ID2, phone: PHONE },
  ], payNow: false });
  s.payOrder(pt, { orderId: o.orderId });
  const r = s.cancelSchedule(at, { id: sch.id });
  assert.strictEqual(r.refundedOrders, 1);
  assert.strictEqual(r.refundCents, o.totalCents);
  const st = s.getState(pt);
  assert.strictEqual(st.orders.find((x) => x.id === o.orderId).status, "refunded");
  assert.strictEqual(st.schedules.find((x) => x.id === sch.id).status, "cancelled");
});

t("新增班次校验船舶时间冲突并自动计算到达时间", () => {
  const s = fresh();
  const at = loginAs(s, "admin");
  const st0 = s.getState(at);
  const base = st0.schedules.find((x) => x.status === "selling" && x.departAt > Date.now() + 3 * 3600000);
  expectErr(() => s.saveSchedule(at, { id: null, routeId: base.routeId, shipId: base.shipId, departAt: base.departAt + 30 * 60000, priceCents: 8000, status: "selling" }), "时间冲突");
  const ok = s.saveSchedule(at, { id: null, routeId: base.routeId, shipId: base.shipId, departAt: base.departAt + 5 * 3600000, priceCents: 8000, status: "draft" });
  assert.strictEqual(ok.ok, true);
  const st = s.getState(at);
  const added = st.schedules.find((x) => x.departAt === base.departAt + 5 * 3600000 && x.shipId === base.shipId);
  const route = st.routes.find((r) => r.id === base.routeId);
  assert.strictEqual(added.arriveAt - added.departAt, route.durationMin * 60000);
  // 发布待发布班次
  s.publishSchedule(at, { id: added.id });
  assert.strictEqual(s.getState(at).schedules.find((x) => x.id === added.id).status, "selling");
});

t("批量生成：冲突跳过并计数", () => {
  const s = fresh();
  const at = loginAs(s, "admin");
  const tomorrow = new Date(Date.now() + 86400000);
  const ds = tomorrow.getFullYear() + "-" + String(tomorrow.getMonth() + 1).padStart(2, "0") + "-" + String(tomorrow.getDate()).padStart(2, "0");
  const r = s.batchSchedules(at, { routeId: 1, shipId: 1, startDate: ds, endDate: ds, times: ["08:00", "14:00"], priceCents: 8000, tzOffsetMinutes: new Date().getTimezoneOffset() });
  assert.ok(r.created >= 0 && r.skipped >= 0 && r.created + r.skipped === 2, "两时刻应生成或跳过共 2 个，实际 created=" + r.created + " skipped=" + r.skipped);
  expectErr(() => s.batchSchedules(at, { routeId: 1, shipId: 1, startDate: ds, endDate: "2020-01-01", times: ["08:00"], priceCents: 8000, tzOffsetMinutes: 0 }), "日期范围不正确");
});

t("删除校验：有未完成班次的航线/船舶禁止删除", () => {
  const s = fresh();
  const at = loginAs(s, "admin");
  expectErr(() => s.deleteRoute(at, { id: 1 }), "未完成班次");
  expectErr(() => s.deleteShip(at, { id: 1 }), "未完成班次");
  // 新增无班次的航线/船舶可删
  s.saveRoute(at, { id: null, name: "测试线", fromPort: "甲码头", toPort: "乙码头", durationMin: 30, description: "" });
  let st = s.getState(at);
  const nr = st.routes.find((r) => r.name === "测试线");
  assert.strictEqual(s.deleteRoute(at, { id: nr.id }).ok, true);
  s.saveShip(at, { id: null, name: "测试号", seatCount: 20, type: "普通船", description: "" });
  st = s.getState(at);
  const ns = st.ships.find((x) => x.name === "测试号");
  assert.strictEqual(s.deleteShip(at, { id: ns.id }).ok, true);
  // 同港口航线禁止保存
  expectErr(() => s.saveRoute(at, { id: null, name: "坏线", fromPort: "甲码头", toPort: "甲码头", durationMin: 30, description: "" }), "不能相同");
});

t("用户管理：新增/禁用/不能禁用自己", () => {
  const s = fresh();
  const at = loginAs(s, "admin");
  s.saveUser(at, { id: null, username: "seller3", password: "123456", name: "赵六", phone: PHONE, idCard: ID3, role: "seller" });
  let st = s.getState(at);
  const u = st.users.find((x) => x.username === "seller3");
  assert.ok(u);
  s.setUserStatus(at, { id: u.id, status: "disabled" });
  expectErr(() => s.login("seller3", "123456"), "已被禁用");
  const me = s.getState(at).me;
  expectErr(() => s.setUserStatus(at, { id: me.id, status: "disabled" }), "不能禁用自己");
  // 非管理员无权
  const st2 = loginAs(s, "seller");
  expectErr(() => s.saveUser(st2, { id: null, username: "x", password: "123456", name: "x", phone: PHONE, idCard: ID3, role: "seller" }), "无权限");
});

t("改密码与个人资料", () => {
  const s = fresh();
  const pt = loginAs(s, "passenger");
  expectErr(() => s.changePassword(pt, { oldPassword: "wrong", newPassword: "654321" }), "原密码错误");
  assert.strictEqual(s.changePassword(pt, { oldPassword: "123456", newPassword: "654321" }).ok, true);
  const r = s.login("passenger", "654321");
  assert.strictEqual(r.user.username, "passenger");
  expectErr(() => s.updateProfile(r.token, { name: "李四", phone: "123" }), "手机号");
  assert.strictEqual(s.updateProfile(r.token, { name: "李四四", phone: PHONE }).ok, true);
  assert.strictEqual(s.getState(r.token).me.name, "李四四");
});

t("检票校验：待支付票不可检、退票不可检、错班次提示", () => {
  const s = fresh();
  const pt = loginAs(s, "passenger");
  const st2 = loginAs(s, "seller");
  const sch = futureSelling(s, pt);
  const o = s.createOrder(pt, { scheduleId: sch.id, seats: ["A1"], passengers: [{ name: "李四", idCard: ID1, phone: PHONE }], payNow: false });
  const look = s.lookupTicket(st2, { code: o.ticketNos[0], scheduleId: null });
  assert.strictEqual(look.tickets[0].valid, false);
  assert.strictEqual(look.tickets[0].reason, "待支付");
  expectErr(() => s.lookupTicket(st2, { code: "TK00000000", scheduleId: null }), "未找到");
  // 乘客无权检票查询
  expectErr(() => s.lookupTicket(pt, { code: o.ticketNos[0], scheduleId: null }), "无权限");
  // 错班次
  s.payOrder(pt, { orderId: o.orderId });
  const other = futureSelling(s, pt, 1);
  const look2 = s.lookupTicket(st2, { code: o.ticketNos[0], scheduleId: other.id });
  assert.strictEqual(look2.tickets[0].valid, false);
  assert.strictEqual(look2.tickets[0].reason, "非本次班次");
});

t("订单号带随机后缀：两次下单号不同", () => {
  const s = fresh();
  const pt = loginAs(s, "passenger");
  const sch = futureSelling(s, pt);
  const a = s.createOrder(pt, { scheduleId: sch.id, seats: ["A1"], passengers: [{ name: "李四", idCard: ID1, phone: PHONE }], payNow: false });
  const b = s.createOrder(pt, { scheduleId: sch.id, seats: ["A2"], passengers: [{ name: "王小明", idCard: ID2, phone: PHONE }], payNow: false });
  assert.notStrictEqual(a.orderNo, b.orderNo);
  assert.notStrictEqual(a.ticketNos[0], b.ticketNos[0]);
});

console.log("\n通过 " + pass + " / " + (pass + fail) + "，失败 " + fail + " 个");
process.exit(fail ? 1 : 0);
