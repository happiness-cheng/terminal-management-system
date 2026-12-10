/* 前端冒烟测试（Node + 轻量 DOM 垫片，实跑整条 UI 流程）
 * 登录页渲染 → 乘客登录 → 首页 → 选座 → 填乘客 → 提交订单 → 确认支付
 * → 船票卡 → 订单页 → 退出 → 售票员登录 → 检票查询 → 确认检票（印章横幅）
 * → 管理员登录 → 数据概览/航线/班次/统计渲染。
 * 用法：node tests/test-ui-flow.js
 */
"use strict";
const assert = require("assert");

global.localStorage = {
  _m: {},
  getItem(k) { return this._m[k] === undefined ? null : this._m[k]; },
  setItem(k, v) { this._m[k] = String(v); },
  removeItem(k) { delete this._m[k]; },
};
function makeEl() {
  return {
    innerHTML: "", value: "", textContent: "", disabled: false, style: {},
    focus() {}, click() {}, setAttribute() {},
    classList: { add() {}, remove() {} },
    addEventListener() {}, querySelector() { return null; }, querySelectorAll() { return []; },
  };
}
const els = {};
global.document = {
  readyState: "complete",
  getElementById(id) { if (!els[id]) els[id] = makeEl(); return els[id]; },
  querySelector() { return null; },
  querySelectorAll() { return []; },
  createElement() { const e = makeEl(); e.click = function () {}; return e; },
  addEventListener() {},
};
global.window = global;
global.addEventListener = function () {};
global.URL = { createObjectURL() { return "blob:x"; }, revokeObjectURL() {} };
global.Blob = function () {};

require("../js/store.js");
require("../js/seed.js");
require("../js/app.js");

const App = global.App;
assert.ok(App, "App 应挂在 window 上");
const appHtml = () => els["app"].innerHTML;
const db = () => JSON.parse(global.localStorage.getItem("ferry-db-v1"));

let pass = 0, fail = 0;
function t(name, fn) {
  try { fn(); pass++; console.log("PASS " + name); }
  catch (e) { fail++; console.log("FAIL " + name + " :: " + e.message); }
}

t("启动渲染登录页：标题/页签/演示账号", () => {
  const h = appHtml();
  assert.ok(h.includes("码头管理系统"), "应有标题");
  assert.ok(h.includes("演示账号"), "应有演示账号");
  assert.ok(h.includes("管理员") && h.includes("售票员") && h.includes("乘客"), "应有三格演示按钮");
  assert.ok(h.includes("注册"), "应有注册页签");
});

let ticketNo = "";
t("乘客全流程：首页→选座→乘客信息→提交订单→支付→船票卡", () => {
  App.quickLogin("passenger");
  let h = appHtml();
  assert.ok(h.includes("出发港口") && h.includes("到达港口"), "乘客首页应有港口搜索");
  assert.ok(h.includes("共 ") && h.includes("班"), "应有班次汇总条");
  const d = db();
  const sch = d.schedules.find((x) => x.status === "selling" && x.departAt > Date.now() + 3 * 3600000);
  assert.ok(sch, "应有未来可售班次");
  App.bookSched(sch.id);
  h = appHtml();
  assert.ok(h.includes("选择座位"), "应进入选座");
  assert.ok(h.includes("船头"), "座位图应有船头标记");
  App.bkToggleSeat("A1");
  h = appHtml();
  assert.ok(h.includes("A1"), "已选座应显示 A1");
  App.bkToPassengers();
  h = appHtml();
  assert.ok(h.includes("乘客信息"), "应进入乘客信息");
  App.bkSetPassenger(0, "name", "李四");
  App.bkSetPassenger(0, "idCard", "110000200001010004");
  App.bkSetPassenger(0, "phone", "13900000001");
  App.bkStep(3);
  h = appHtml();
  assert.ok(h.includes("确认支付") || h.includes("提交订单"), "应进入确认页");
  App.bkSubmit();
  h = appHtml();
  assert.ok(h.includes("确认支付"), "提交后应显示确认支付与倒计时");
  assert.ok(h.includes("剩余支付时间"), "应有 15 分钟倒计时");
  App.bkPay();
  h = appHtml();
  assert.ok(h.includes("购票成功"), "支付后应显示购票成功");
  assert.ok(h.includes("票号"), "船票卡应显示票号");
  const d2 = db();
  const tk = d2.tickets.find((x) => x.status === "sold");
  assert.ok(tk, "应有已售船票");
  ticketNo = tk.ticketNo;
  App.bookingDone();
  h = appHtml();
  assert.ok(h.includes("已支付"), "订单页应有已支付订单");
});

t("售票员检票：按票号查询→确认检票→已检票印章", () => {
  App.logout();
  App.quickLogin("seller");
  let h = appHtml();
  assert.ok(h.includes("检票"), "售票员默认首屏应为检票");
  assert.ok(h.includes("今日班次检票进度"), "应有检票进度条");
  App.chkSetCode(ticketNo);
  App.doLookup();
  h = appHtml();
  assert.ok(h.includes("确认检票"), "查询后应显示确认检票按钮");
  assert.ok(h.includes("李四"), "应显示乘客姓名");
  const d = db();
  const tk = d.tickets.find((x) => x.ticketNo === ticketNo);
  App.doCheckin(tk.id);
  h = appHtml();
  assert.ok(h.includes("已检票"), "检票成功应显示已检票印章横幅");
  // 检票记录页
  App.setView("records");
  h = appHtml();
  assert.ok(h.includes("检票时间") && h.includes("李四"), "检票记录应有该条记录");
  // 我的业绩页
  App.setView("performance");
  h = appHtml();
  assert.ok(h.includes("今日售票") && h.includes("累计售票"), "业绩页应有指标");
});

t("管理员：数据概览/航线/船舶/班次/用户/订单/统计均可渲染", () => {
  App.logout();
  App.quickLogin("admin");
  let h = appHtml();
  assert.ok(h.includes("数据概览"), "默认数据概览");
  assert.ok(h.includes("今日售票") && h.includes("近 7 日售票趋势"), "概览应有指标卡与趋势图");
  assert.ok(h.includes("<svg"), "趋势图应为 SVG");
  App.setView("routes");
  h = appHtml();
  assert.ok(h.includes("海滨—海岛线") && h.includes("新增航线"), "航线页");
  App.setView("ships");
  h = appHtml();
  assert.ok(h.includes("海鸥号") && h.includes("新增船舶"), "船舶页");
  App.setView("schedules");
  h = appHtml();
  assert.ok(h.includes("批量生成") && h.includes("新增班次"), "班次页");
  App.setView("users");
  h = appHtml();
  assert.ok(h.includes("admin") && h.includes("新增用户"), "用户页");
  App.setView("orders");
  h = appHtml();
  assert.ok(h.includes("订单号"), "订单页");
  App.setView("stats");
  h = appHtml();
  assert.ok(h.includes("售票统计") && h.includes("上座率") && h.includes("收入统计") && h.includes("售票员业绩"), "统计四页签");
  assert.ok(h.includes("导出报表"), "统计应有导出");
  App.setView("profile");
  h = appHtml();
  assert.ok(h.includes("修改密码"), "个人中心");
});

t("注册页可切换并建号登录", () => {
  App.logout();
  App.setLoginMode("register");
  assert.ok(appHtml().includes("身份证号"), "注册页应有身份证号字段");
  App.setLoginMode("login");
});

console.log("\n通过 " + pass + " / " + (pass + fail) + "，失败 " + fail + " 个");
process.exit(fail ? 1 : 0);
