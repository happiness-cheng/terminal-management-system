/* 码头管理系统 · 种子数据
 * 只含演示基础数据：4 条航线、4 艘船、9 个用户、约 112 个班次。
 * 不含任何订单、船票、检票记录（原版快照里的测试订单/船票/检票记录不复制）。
 * 种子用户身份证号、手机号均为明显虚构的占位值（11000020000101000x /
 * 1380000000x），不是真实个人信息。
 */
(function (root) {
  "use strict";

  // 每日 8 班：时刻 / 航线下标 / 船舶下标 / 票价（分）
  var DAY_PLAN = [
    { time: "08:00", route: 0, ship: 0, price: 8000 },
    { time: "09:00", route: 2, ship: 2, price: 5000 },
    { time: "10:30", route: 0, ship: 1, price: 10000 },
    { time: "11:00", route: 3, ship: 3, price: 5000 },
    { time: "14:00", route: 1, ship: 0, price: 8000 },
    { time: "15:30", route: 2, ship: 2, price: 5000 },
    { time: "16:30", route: 0, ship: 1, price: 10000 },
    { time: "17:30", route: 1, ship: 0, price: 8000 },
  ];

  function dayTime(dayOffset, time) {
    var parts = time.split(":");
    var base = new Date();
    base.setHours(0, 0, 0, 0);
    var d = new Date(base.getTime() + dayOffset * 86400000);
    d.setHours(Number(parts[0]), Number(parts[1]), 0, 0);
    return d.getTime();
  }

  function buildSeed() {
    var hashPw = root.FerryStore.hashPw;
    var pw = hashPw("123456");
    var now = Date.now();
    var users = [
      { username: "admin", passwordHash: pw, name: "管理员", phone: "13800000001", idCard: "110000200001010001", role: "admin" },
      { username: "seller", passwordHash: pw, name: "张三", phone: "13800000002", idCard: "110000200001010002", role: "seller" },
      { username: "seller2", passwordHash: pw, name: "王五", phone: "13800000003", idCard: "110000200001010003", role: "seller" },
      { username: "passenger", passwordHash: pw, name: "李四", phone: "13800000004", idCard: "110000200001010004", role: "passenger" },
      { username: "wangxm", passwordHash: pw, name: "王小明", phone: "13900000005", idCard: "110000200001010005", role: "passenger" },
      { username: "liuyang", passwordHash: pw, name: "刘洋", phone: "13900000006", idCard: "110000200001010006", role: "passenger" },
      { username: "chenjing", passwordHash: pw, name: "陈静", phone: "13900000007", idCard: "110000200001010007", role: "passenger" },
      { username: "yangfan", passwordHash: pw, name: "杨帆", phone: "13900000008", idCard: "110000200001010008", role: "passenger" },
      { username: "zhaolei", passwordHash: pw, name: "赵磊", phone: "13900000009", idCard: "110000200001010009", role: "passenger" },
    ].map(function (u, i) {
      return {
        id: i + 1, username: u.username, passwordHash: u.passwordHash, name: u.name,
        phone: u.phone, idCard: u.idCard, role: u.role,
        status: "active", failCount: 0, lockedUntil: null, createdAt: now,
      };
    });

    var routes = [
      { id: 1, name: "海滨—海岛线", fromPort: "海滨码头", toPort: "海岛码头", durationMin: 90, description: "" },
      { id: 2, name: "海岛—海滨线", fromPort: "海岛码头", toPort: "海滨码头", durationMin: 90, description: "" },
      { id: 3, name: "海滨—渔港线", fromPort: "海滨码头", toPort: "渔港码头", durationMin: 60, description: "" },
      { id: 4, name: "渔港—海滨线", fromPort: "渔港码头", toPort: "海滨码头", durationMin: 60, description: "" },
    ];
    var ships = [
      { id: 1, name: "海鸥号", seatCount: 100, type: "普通船", description: "" },
      { id: 2, name: "远航号", seatCount: 120, type: "高速船", description: "" },
      { id: 3, name: "逐浪号", seatCount: 80, type: "豪华船", description: "" },
      { id: 4, name: "启航号", seatCount: 60, type: "普通船", description: "" },
    ];

    var schedules = [];
    var id = 1;
    for (var d = 0; d <= 13; d++) {
      for (var k = 0; k < DAY_PLAN.length; k++) {
        var p = DAY_PLAN[k];
        var r = routes[p.route];
        var depart = dayTime(d, p.time);
        // 第 11 天起每天 11:00 / 15:30 两班为待发布，其余售票中；
        // 当天已过时刻的班次仍为售票中状态，界面按时间显示为已发船。
        var status = (d >= 10 && (p.time === "11:00" || p.time === "15:30")) ? "draft" : "selling";
        schedules.push({
          id: id++, routeId: r.id, shipId: ships[p.ship].id,
          departAt: depart, arriveAt: depart + r.durationMin * 60000,
          priceCents: p.price, status: status,
        });
      }
    }

    return {
      users: users, routes: routes, ships: ships, schedules: schedules,
      orders: [], tickets: [], checkins: [], logs: [], sessions: [],
      seq: { user: 10, route: 5, ship: 5, schedule: id, order: 1, ticket: 1, checkin: 1, log: 1 },
    };
  }

  // 未来班次不足时补班（bootstrap 调用）：从明天起补 days 天，冲突时段跳过。
  function buildFutureSchedules(db, days) {
    var routes = {};
    var ships = {};
    db.routes.forEach(function (r) { routes[r.id] = r; });
    db.ships.forEach(function (s) { ships[s.id] = s; });
    var rows = [];
    for (var d = 1; d <= days; d++) {
      for (var k = 0; k < DAY_PLAN.length; k++) {
        var p = DAY_PLAN[k];
        var r = routes[p.route + 1];
        var sh = ships[p.ship + 1];
        if (!r || !sh) continue;
        var depart = dayTime(d, p.time);
        var arrive = depart + r.durationMin * 60000;
        var conflict = db.schedules.some(function (s) {
          return s.shipId === sh.id && s.status !== "cancelled" && depart < s.arriveAt && arrive > s.departAt;
        }) || rows.some(function (x) { return x.shipId === sh.id && depart < x.arriveAt && arrive > x.departAt; });
        if (conflict) continue;
        rows.push({ routeId: r.id, shipId: sh.id, departAt: depart, arriveAt: arrive, priceCents: p.price, status: "selling" });
      }
    }
    return rows;
  }

  root.FerrySeed = { buildSeed: buildSeed, buildFutureSchedules: buildFutureSchedules, DAY_PLAN: DAY_PLAN };
  if (typeof module !== "undefined" && module.exports) module.exports = root.FerrySeed;
})(typeof window !== "undefined" ? window : globalThis);
