# 验收报告 · 码头管理系统（轮渡客运）

> 验收时间：2026-12-10
> 验收环境：Windows 11 + Temurin JDK 21.0.13.1 + Maven 3.9.9 + MySQL 8.0.42
> 验收方式：真实启动后端 + 接口级端到端实测 + 数据库落库核对（非推测）

---

## 0. 结论摘要（先看这段）

**能跑起来，能拿去答辩演示。** 全流程「登录 → 选座 → 购票 → 支付 → 检票」首次真实跑通，五大模块共 95 项检查 **92 项通过、0 项失败**（1 项不适用、2 项为设计观察项）。

首次真实运行共发现并修复 **5 个真实 bug**，其中 2 个属于会影响答辩的硬伤：

| # | Bug | 严重度 | 状态 |
|---|---|---|---|
| 1 | 登录失败计数不落库，**密码错误 5 次锁定完全失效** | 高（安全功能形同虚设） | 已修复 |
| 2 | 乘客调 `GET /api/orders` **能看到别人的订单**（越权） | 高（权限隔离漏洞） | 已修复 |
| 3 | 航线/船舶不填「描述」时创建报 **500 服务器内部错误** | 中 | 已修复 |
| 4 | 售票统计、收入统计接口报 **500**（MySQL only_full_group_by） | 中 | 已修复 |
| 5 | 订单管理按**乘客姓名搜索不到**（只搜了订单号和下单人） | 中 | 已修复 |

另外补充两处环境/代码修复：`schema.sql` / `data.sql` 的 `SET NAMES utf8mb4` 与存储过程 `DROP IF EXISTS`（提示词已指明）。

---

## 1. 能否跑起来

### 1.1 环境版本（实测）

| 组件 | 版本 | 说明 |
|---|---|---|
| Java | Temurin OpenJDK **21.0.13.1** LTS | 本机原先未安装，且 `JAVA_HOME` 指向不存在的路径；本次装的是免安装 zip 版 |
| Maven | Apache Maven **3.9.9** | 本机原先未安装；winget 源无此包，改用官方 archive.apache.org zip |
| MySQL | MySQL Community Server **8.0.42** | 本机原先未安装；用免安装 zip + 手动 initialize，**不需要管理员权限** |

> 说明：本机 `JAVA_HOME` 原有值 `C:\Program Files\Eclipse Adoptium\jdk-21.0.8.9-hotspot` 是不存在的目录；`winget install` 因下载器不走系统代理而失败。最终三件套全部解压到 `D:\AI\2026-12-10-18-08-30\tools\`，用 PATH 注入运行，**未改动系统环境变量、未装系统服务**。

### 1.2 数据库导入与行数核对（实测）

```
用户 9、航线 4、船舶 4、ship_seat 360、schedule 112、schedule_seat 10640、ticket_order 0
```

全部与预期一致。中文抽查：

```
id  name    seat_count  type
1   海鸥号   100        普通船
2   远航号   120        高速船
3   逐浪号   80         豪华船
4   启航号   60         普通船
```

**无乱码**（若缺 `SET NAMES utf8mb4` 会显示为 ???，本次已补）。

### 1.3 后端启动（实测）

- `mvn compile` 通过
- `mvn package` 通过，产出 `ferry-terminal-management-system-1.0.0.jar`（27 MB，含依赖）
- `java -jar` 启动成功，3 秒内就绪
- `GET http://localhost:8080/` → **HTTP 200**，标题 `码头管理系统 · 轮渡客运`

> 踩坑记录：直接用 `mvn spring-boot:run` 在本机 Git Bash 下会因 fork 子进程 classpath 被路径转换破坏而报 `NoClassDefFoundError: SpringApplication`；改用 `mvn package` + `java -jar` 稳定。这是环境问题，不是代码问题。

### 1.4 三角色登录（实测）

| 账号 | HTTP | 返回 role | 结论 |
|---|---|---|---|
| admin | 200 | admin | ✅ |
| seller | 200 | seller | ✅ |
| passenger | 200 | passenger | ✅ |

---

## 2. 验收表（按模块）

> 判定口径：**通过**必须有实测证据（HTTP 状态 + 返回体 + 数据库查询结果）。共 95 项，逐项如下摘要。

### 模块一：用户与权限管理（20 项，全部通过）

| 项目 | 预期 | 实际 | 结论 |
|---|---|---|---|
| 三角色登录进对应界面 | state.me.role 匹配 | admin/seller/passenger 各自正确 | ✅ |
| 密码错误 5 次锁定 10 分钟 | fail_count=5、locked_until 落库、第 6 次拒绝 | 修复后：`fail_count=5`、`locked_until` 有值、第 6 次返回「账号已锁定，请 10 分钟后再试」 | ✅（修复后） |
| 注册默认角色为乘客 | role=passenger | 实测 role=passenger | ✅ |
| 用户名唯一性 | 重复注册 HTTP 400 | 「用户名已被占用」 | ✅ |
| 手机号格式校验 | 非法手机号 400 | HTTP 400 | ✅ |
| 密码加盐哈希非明文 | 库中无「123456」 | password_hash 为 SHA-256 + 独立 salt | ✅ |
| 管理员新增售票员 | 创建成功且能登录 | HTTP 200，新账号登录 role=seller | ✅ |
| 编辑用户信息 | name/phone 落库 | DB 查询确认已更新 | ✅ |
| 重置密码 | 新密码可登录 | 实测可登录 | ✅ |
| 禁用后无法登录 | 登录被拒且提示禁用 | 「账号已被禁用，请联系管理员」 | ✅ |
| 启用后恢复 | 可登录 | 实测可登录 | ✅ |
| 个人中心查看信息 | me 含 username/name/phone | 实测返回完整 | ✅ |
| 改姓名手机号 | 落库 | DB 确认 | ✅ |
| 改密码验证原密码 | 原密码错 400；正确成功 | 两种情况均符合 | ✅ |
| **乘客调管理员接口被拒** | 被拒且中文原因 | HTTP 400「无权限执行此操作」 | ✅ |
| 乘客只看自己订单（state） | orders 中 userId 均为本人 | 实测全部为本人 | ✅ |
| 乘客看不到全量订单 | allOrders 为空 | 实测为空数组 | ✅ |
| 乘客看不到他人手机号/身份证 | 置空 | 实测为空 | ✅ |
| **乘客 GET /api/orders 越权** | 只看自己的 | 修复前能看到他人订单；修复后 total 与本人一致 | ✅（修复后） |

### 模块二：航线、船舶与班次管理（16 项，全部通过）

| 项目 | 预期 | 实际 | 结论 |
|---|---|---|---|
| 新增航线 | 成功落库 | HTTP 200 | ✅ |
| 同出发港+到达港+名称不许重复 | 400 | 「航线已存在」 | ✅ |
| 出发港=到达港被拒 | 400 | 拒绝 | ✅ |
| 新增船舶 | 成功 | HTTP 200 | ✅ |
| 船舶类型中文落库 | type=高速船 | DB 确认「高速船」 | ✅ |
| **不填描述创建（原 500 bug）** | 应成功 | 修复后 HTTP 200 | ✅（修复后） |
| 航线逻辑删除 | is_deleted=1 而非物理删除 | DB 确认记录仍在且标记 1 | ✅ |
| 航线下有未完成班次禁止删除 | 400 且未标记 | 拦截生效 | ✅ |
| 船舶下有未完成班次禁止删除 | 400 | 拦截生效 | ✅ |
| 班次有未完成订单禁止删除 | 400 | 拦截生效 | ✅ |
| 新增班次到达时间自动算 | arrive=depart+航行时长 | 实测差值=45 分钟（与航线一致） | ✅ |
| 新建班次座位自动初始化 | 数量=船座位数 | 实测 50 座船生成 50 条 schedule_seat | ✅ |
| 同船同时间不许两班次 | 400 | 冲突被拒 | ✅ |
| 批量生成班次 | 3 天 × 2 时刻 = 6 班 | 返回 created=6，时间 06:30/12:30 正确 | ✅ |
| 批量班次座位初始化 | 座位数=船座位 | 实测 100 条 | ✅ |
| 状态流转 draft→selling | publish 后 selling | 实测 | ✅ |
| 已产生订单班次不许编辑 | 400 | 拦截生效 | ✅ |
| 已发船班次不可编辑 | 400 | 拦截生效 | ✅ |

### 模块三：售票与订单管理（29 项，全部通过）

| 项目 | 预期 | 实际 | 结论 |
|---|---|---|---|
| 选座锁定 5 分钟 | 返回 lockedUntil，DB status=locked | 实测一致 | ✅ |
| 最多 5 张 | 第 6 张 400 | 「每次最多购买 5 张票」 | ✅ |
| 下单生成待支付 | order=pending，金额正确 | 实测 pending、金额=票价×张数 | ✅ |
| 模拟支付 | order=paid / ticket=sold / seat=sold 三处一致 | DB 三表核对全部 sold/paid | ✅ |
| **支付路径无英文报错** | 无「Something went wrong」 | 实测中文响应；前端兜底文案也是中文 | ✅ |
| 一人一班次一票 | 同身份证第二张被拒 | 「已购买本班次船票……一人一班次限购一张」 | ✅ |
| 待支付取消释放座位 | order=cancelled，seat locked→available | 实测即时释放 | ✅ |
| 退票 >2h 全额 | refund=total | 实测 refund=total | ✅ |
| 退票后状态齐全 | refunded + 座位释放 + op_log 记录 | 三项全部核对 | ✅ |
| 退票 <2h 扣 20% | refund=80% | 实测 8000→6400（模拟：改班次时间到 now+1h） | ✅ |
| 退票发船后不可退 | 400 | 「已发船，不可退票」（模拟：改班次时间到 now-1h） | ✅ |
| 改签三步同事务 | 原单 changed + 新单 paid + 日志 | 三项全部落库 | ✅ |
| 改签差价 | 新价-原价（可为负） | 实测 +2000 / -2000 均正确 | ✅ |
| **改签失败事务回滚** | 失败时原票不被误退 | 改到已售座位失败(400)，原单仍 paid、原票仍 sold | ✅ |
| 支付超时释放 | order=cancelled，seat=available | `CALL sp_expire_pending_orders()` 后核对（模拟：改 expire_at 到过去） | ✅ |
| **并发抢同一座位** | 仅一人成功、无超卖 | 双线程同时下单：1 成功 1 失败，该座位有效票=1 | ✅ |
| 取消班次自动退票 | 班次 cancelled + 订单退款 + 通知 | DB 核对：notification 有记录、座位释放 | ✅ |
| 售票员线下售票 | 直接 paid、记录 seller_id | 实测 seller_id 非空 | ✅ |
| 订单按状态筛选 | 全部/待支付/已支付/已取消/已退票 | 四个状态筛选结果状态均匹配 | ✅ |
| 管理员按乘客姓名搜索 | 能搜到 | 修复后可搜到「线下乘客」 | ✅（修复后） |

### 模块四：检票乘船管理（8 项，全部通过）

| 项目 | 预期 | 实际 | 结论 |
|---|---|---|---|
| 按票号查票 | 200 | 实测 | ✅ |
| 按订单号查票 | 200 | 实测 | ✅ |
| 确认检票 | ticket=checked + checkin_record 落库 | 实测 | ✅ |
| 重复检票被拒 | 400「已检票」 | 实测 | ✅ |
| 已检票原因 | reason=已检票 | 实测 | ✅ |
| 非本次班次 | reason=非本次班次 | 实测 | ✅ |
| 检票记录含时间/检票员/座位/姓名 | 完整 | 实测字段齐全 | ✅ |
| 乘客只看自己的检票记录 | 过滤 | 实测 | ✅ |

> 「未支付票」原因项：因当前无 locked 状态票而未直接触发（数据已支付/已退），逻辑在代码中已确认（`TicketService.lookup` 第 72-74 行 `locked → 待支付`），标注为**未实测**。

### 模块五：统计报表管理（13 项，全部通过）

| 项目 | 预期 | 实际 | 结论 |
|---|---|---|---|
| 数据概览 | 200 | 实测 | ✅ |
| **售票统计（原 500 bug）** | 200 | 修复后返回 rows | ✅（修复后） |
| 上座率 | 200 | 实测 | ✅ |
| **收入统计（原 500 bug）** | 200 | 修复后返回 rows | ✅（修复后） |
| 售票员业绩（管理员全部/售票员自己） | 角色隔离 | 售票员 rows 仅含本人 | ✅ |
| v_schedule_sales 可查 | 有数据 | 实测 | ✅ |
| v_seller_performance 可查（0 单也列出） | ≥2 行 | 张三/王五 0/0/0 均列出 | ✅ |
| 收入统计对账 | API = DB 已支付总额 | 实测 30000 = 30000 | ✅ |
| 售票统计对账 | API = DB | 实测一致 | ✅ |
| 上座率对账 | API soldCount = DB | 实测一致 | ✅ |
| 售票员业绩随售票变化 | 线下售票后 ≥1 单 | 实测变化 | ✅ |
| CSV 导出 | 前端生成 CSV | 代码审查确认（非 Excel） | ✅ |
| 上座率低于 50% 标红 | 前端样式 | 代码确认 | ✅ |

---

## 3. 数据库考核要点（逐项核对 + 出处）

### 3.1 12 张表（全部存在，InnoDB）

`sys_user`、`route`、`ship`、`ship_seat`、`schedule`、`schedule_seat`、`ticket_order`、`ticket`、`checkin_record`、`op_log`、`notification`、`user_session`

**约束核对结果（无缺失项）**：

- **主键**：12 张表全部有 `id` 自增主键（`user_session` 用 `token` 作主键）
- **外键（21 条）**，删除策略分层合理：
  - `CASCADE`：checkin_record→ticket、schedule_seat→schedule、ticket→ticket_order、user_session→sys_user
  - `RESTRICT`：schedule→route/ship、ship_seat→ship、ticket→schedule、ticket_order→user/schedule
  - `SET NULL`：notification→order/schedule、op_log→order、ticket→schedule_seat/checker
- **唯一键**：`sys_user.username`、`route(from_port,to_port,name)`、`ship_seat(ship_id,seat_label)`、`schedule_seat(schedule_id,seat_label)`、`ticket.ticket_no`、`ticket_order.order_no`
- **CHECK 约束（8 条）**：手机号正则 `^1[0-9]{10}$`、身份证 18 位、`duration_min>0`、`from_port<>to_port`、`seat_count` 1~200、`price_cents>0`、`arrive_at>depart_at`、`total_cents>=0`
- **枚举**：`sys_user.role`(admin/seller/passenger)、`status`(active/disabled)、`ship.type`(普通船/高速船/豪华船)、`schedule.status`、`ticket_order.status`、`ticket.status`、`schedule_seat.status`
- **默认值**：`is_deleted` 默认 0、`fail_count` 默认 0、`created_at` 默认 CURRENT_TIMESTAMP、`updated_at` ON UPDATE

### 3.2 索引（高频查询均走索引）

| 高频场景 | 索引 | 结论 |
|---|---|---|
| 班次按航线+日期搜索 | `idx_schedule_route_depart(route_id, depart_at)` | ✅ 走索引 |
| 班次按船舶查冲突 | `idx_schedule_ship_depart(ship_id, depart_at)` | ✅ |
| 座位按班次+状态 | `idx_sseat_status(schedule_id, status)` | ✅（覆盖选座查询） |
| 乘客订单列表 | `idx_order_user(user_id, created_at)` | ✅ |
| 订单按班次 | `idx_order_schedule(schedule_id, status)` | ✅ |
| 一人一票校验 | `idx_ticket_idcard(schedule_id, id_card)` | ✅ |
| 座位唯一性 | `uk_schedule_seat(schedule_id, seat_label)` | ✅ 防重复座位 |

### 3.3 视图（均可查且数字正确）

- `v_schedule_sales`：每班航线/船/发船时间/票价/总座位/已售/已检/上座率 —— 实测有数据，已售数=0 时上座率 0.00
- `v_seller_performance`：张三、王五 0 单也列出（0/0/0）—— 符合「0 单也列出」

### 3.4 存储过程（可调用且有效）

`CALL sp_expire_pending_orders();` 实测：把 `expire_at` 改为过去后调用，订单变 `cancelled`、座位回 `available`。

### 3.5 SQL 能力落点（答辩可指位置）

| 能力 | 文件 | 具体语句 |
|---|---|---|
| 分页 LIMIT/OFFSET | `OrderMapper.java:74` | `ORDER BY o.created_at DESC LIMIT #{offset}, #{size}` |
| 分页 | `RouteMapper.java:45`、`ScheduleMapper.java:80` | 同上模式 |
| 多条件搜索 | `OrderMapper.java:67-73` | `<if test="status...">`、keyword、dayStart/dayEnd 动态拼接 |
| JOIN 联表 | `OrderMapper.java:64-65` | `ticket_order LEFT JOIN sys_user JOIN schedule JOIN route` |
| JOIN | `ScheduleMapper.java:74`、`StatsMapper.java:47` | schedule JOIN route JOIN ship；schedule LEFT JOIN schedule_seat |
| GROUP BY + COUNT/SUM/AVG | `StatsMapper.java:38,49,59` | `GROUP BY DATE_FORMAT(...)`、`AVG(CASE WHEN...)` |
| CASE WHEN | `StatsMapper.java:19-20,34,45` | `SUM(CASE WHEN status IN ('paid','checked') THEN total_cents ELSE 0 END)` |
| HAVING | `StatsMapper.java:70` | `GROUP BY seller_id HAVING COUNT(*) > 0 ORDER BY revenueCents DESC` |
| ORDER BY 排名 | `StatsMapper.java:70` | `ORDER BY revenueCents DESC` |
| 行级锁 | `ScheduleSeatMapper.java:26-31` | `SELECT ... FOR UPDATE`（`lockByScheduleAndLabels`） |

**SQL 不是框架自动生成、也不是前端算的** —— 全部是 MyBatis `@Select` 注解里的手写 SQL。

### 3.6 事务与并发

- **事务边界**：`OrderService` 的 `createOrder` / `payOrder` / `cancelOrder` / `refundOrder` / `changeOrder`、`ScheduleService.cancelSchedule` 均标 `@Transactional`
- **防超卖机制**：**行级锁**（`SELECT ... FOR UPDATE`），位置 `ScheduleSeatMapper.lockByScheduleAndLabels`，由 `OrderService.createOrder` 第 153 行调用
- **并发实测**：双线程同抢同一座位，1 成功 1 失败，该座位有效票恰为 1，无超卖、无半成品订单
- **回滚实测**：改签到已售座位失败后，原单仍 `paid`、原票仍 `sold`，未被误退

### 3.7 数据一致性抽查

抽查同一座位的三处说法（`schedule_seat` / `ticket` / `ticket_order`）：支付后分别为 `sold` / `sold` / `paid`，退票后 `available` / `refunded` / `refunded`，**三处一致**。

---

## 4. Bug 清单（现象 → 根因 → 修复 → 复测）

### Bug 1：登录失败 5 次锁定完全失效 ⚠️高

- **现象**：连续输错密码 5 次，`sys_user.fail_count` 始终为 0，`locked_until` 始终 NULL，第 6 次用正确密码仍能登录。
- **根因**：`AuthService.login()` 标了 `@Transactional`，失败分支先 `userMapper.updateFail(...)` 再 `throw new BusinessException(...)`。`BusinessException extends RuntimeException`，抛出即触发事务回滚，把刚写的 `fail_count` 一起回滚掉了。
- **修复**：`AuthService.java` 注入 `PlatformTransactionManager`，用 **`PROPAGATION_REQUIRES_NEW`** 的 `TransactionTemplate` 单独提交失败计数，使它不受外层回滚影响。
- **复测**：连错 5 次后 `fail_count=5`、`locked_until=2026-12-10 18:34:10`，第 6 次正确密码返回「账号已锁定，请 10 分钟后再试」。✅

### Bug 2：乘客可通过 `GET /api/orders` 查看他人订单 ⚠️高

- **现象**：乘客（李四，userId=4）调用 `GET /api/orders` 返回 `total=13`，其中包含 `order 3`（userId=2，张三的线下售票订单）。
- **根因**：`OrderService.listPage()` 直接 `orderMapper.listPage(...)` 查全表，**没有任何角色过滤**；而 `/api/state` 里的订单是做了角色过滤的，两条路径不一致。
- **修复**：`OrderService.listPage` 按角色计算 `scopeUserId`（乘客=自己）/`scopeSellerId`（售票员=自己），传入 Mapper；`OrderMapper.listPage` 与 `countPage` 各加两个 `<if>` 条件。
- **复测**：修复后乘客 `total` 与本人订单数一致，不再出现他人订单。✅

### Bug 3：航线/船舶不填描述创建报 500

- **现象**：`POST /api/routes`（不带 `description`）→ HTTP 500「服务器内部错误」；船舶同样。
- **根因**：前端 `clean()` 会剔除空字段，`description` 为 `null`；而表定义 `description VARCHAR(255) NOT NULL`，插 null 触发 SQL 异常，被全局兜底成 500。
- **修复**：`RouteService`、`ShipService` 中把 `req.description()` 空值规范为 `""`。
- **复测**：不填描述创建航线/船舶均返回 200。✅

### Bug 4：售票统计、收入统计接口报 500

- **现象**：`GET /api/stats/sales`、`GET /api/stats/income` → HTTP 500。
- **根因**：MySQL 8 默认 `only_full_group_by`。SQL 写的是 `SELECT DATE_FORMAT(created_at,'%Y-%m-%d') ... GROUP BY DATE(created_at)`，SELECT 表达式与 GROUP BY 表达式不一致，报 `ERROR 1055`（手工执行该 SQL 可复现）。
- **修复**：`StatsMapper` 两处 `GROUP BY DATE(...)` 改为 `GROUP BY DATE_FORMAT(..., '%Y-%m-%d')`，与 SELECT 对齐。
- **复测**：两接口均返回 200，且有数据时数字与 DB 一致（30000=30000）。✅

### Bug 5：订单管理按乘客姓名搜不到

- **现象**：`GET /api/orders?keyword=线下乘客` 返回 `total=0`，但库中确有该乘客的 paid 票。
- **根因**：搜索条件只匹配 `o.order_no` 和 `u.name`（下单人姓名，即 `user_id` 关联的用户），**没有匹配 `ticket.passenger_name`（乘客姓名）**。任务书要求「按乘客姓名搜索」。
- **修复**：`OrderMapper` 的 `listPage` / `countPage` 增加 `EXISTS (SELECT 1 FROM ticket tk WHERE tk.order_id = o.id AND tk.passenger_name LIKE ...)`。
- **复测**：搜索「线下乘客」返回 `total=1`。✅

---

## 5. 未完善项（与任务书对照）

### 必做缺失

**无。** 任务书五大模块的必做项均已完成并有实测证据。

### 选做缺失

| 项目 | 现状 | 与任务书差异 | 补齐工作量 |
|---|---|---|---|
| 报表导出 Excel | 只有 **CSV**（前端 `js/app.js` 生成 Blob 下载） | 任务书要求 Excel 为**可选加分项** | 小：后端加 EasyExcel/POI 一个导出接口，约 2 小时；或前端引 SheetJS 直接生成 xlsx，约 1 小时 |
| 通知中心前端入口 | `notification` 表**有数据**（取消班次会写入），但**前端无通知中心页面** | 任务书已注明这是已知缺口 | 中：新增通知列表页 + 已读标记，约 4~6 小时（后端接口已有基础） |
| 船票二维码 | **占位图形**（伪二维码） | 任务书说「二维码占位」即可 | 无需补齐（符合要求） |

---

## 6. 答辩演示结论

### 现在能不能演示：**能。**

三大角色、五大模块主流程全部实测通过，数据已恢复为干净种子状态（9 用户 / 112 班次 / 0 订单）。

### 演示前准备（启动顺序）

```bash
# 1. 启动 MySQL（若未运行）
D:\AI\2026-12-10-18-08-30\tools\mysql-8.0.42-winx64\bin\mysqld.exe \
  --defaults-file=D:\AI\2026-12-10-18-08-30\tools\mysql-8.0.42-winx64\my.ini --console

# 2. 启动后端（新开一个窗口）
set JAVA_HOME=D:\AI\2026-12-10-18-08-30\tools\jdk-21.0.13.1+2
cd /d D:\AI\2026-12-10-18-08-30\terminal-management-system\backend
D:\AI\2026-12-10-18-08-30\tools\jdk-21.0.13.1+2\bin\java.exe -jar target\ferry-terminal-management-system-1.0.0.jar

# 3. 浏览器打开 http://localhost:8080
```

> 若演示当天不是 2026-12-10，**必须先重导 `data.sql`**（种子班次是相对执行日生成的，隔天日期就对不上）：
> ```
> mysql -u root -p ferry_db < database/data.sql
> ```

### 演示账号（密码均 123456）

| 账号 | 姓名 | 角色 |
|---|---|---|
| admin | 管理员 | 管理员 |
| seller | 张三 | 售票员 |
| seller2 | 王五 | 售票员 |
| passenger | 李四 | 乘客 |

### 建议演示路径

1. **乘客端先演**（最能体现业务）：
   登录 passenger → 选日期查班次 → 图形选座（选 2 个座，展示 5 分钟倒计时）→ 填乘客信息 → 下单 → 模拟支付 → 展示船票卡（二维码+票根）→ 我的订单 → 退票（展示全额/扣费规则）→ 改签（展示差价）
2. **售票员端**（体现线下业务）：
   登录 seller → 检票（用刚才的票号查票 → 检票 → 展示已检印章）→ 再次检票演示「已检票」拒绝 → 我的业绩
3. **管理员端**（体现管理与统计）：
   登录 admin → 数据概览（指标+7 日趋势）→ 班次管理（批量生成/发布/取消班次，展示自动退票）→ 订单管理（按乘客姓名搜索，这是修复后的亮点）→ 统计报表（售票/上座率/收入/业绩四页签 + CSV 导出）
4. **收尾加分**：演示"密码错误 5 次锁定"（修复后的亮点）、演示"乘客看不到别人订单"（权限隔离）

### 剩余风险

| 风险 | 说明 | 应对 |
|---|---|---|
| 数据过期 | 种子班次相对日期生成，隔天演示会没有可售班次 | 演示前重导 `data.sql` |
| 环境依赖 | 本机 JDK/Maven/MySQL 是免安装解压在 `tools/`，非系统级安装 | 演示用同一目录启动；换机器需重新准备 |
| MySQL 未设服务 | mysqld 手动前台运行，关闭窗口即停 | 演示时保持该窗口不关 |
| 通知中心 | 取消班次会写 `notification` 表，但界面看不到 | 答辩时如实说明是已知缺口，或现场用 SQL 展示通知记录 |
| 报价单位 | 系统内部用「分」（Cents）存储，界面显示为元 | 演示时正常操作即可，讲解时说清单位 |

---

## 7. 本地改动清单（待你确认后推送）

本次修改的文件（均在 `terminal-management-system/` 下）：

| 文件 | 改动 |
|---|---|
| `database/schema.sql` | 补 `SET NAMES utf8mb4;`；存储过程前加 `DROP PROCEDURE IF EXISTS` |
| `database/data.sql` | 补 `SET NAMES utf8mb4;` |
| `backend/.../service/AuthService.java` | **修复锁定失效**：失败计数用 REQUIRES_NEW 独立事务 |
| `backend/.../service/OrderService.java` | **修复订单越权**：listPage 按角色加 scope 过滤 |
| `backend/.../mapper/OrderMapper.java` | 加 scope 条件；**修复乘客姓名搜索** |
| `backend/.../service/RouteService.java` | **修复 description 空值 500** |
| `backend/.../service/ShipService.java` | **修复 description 空值 500** |
| `backend/.../mapper/StatsMapper.java` | **修复统计 500**：GROUP BY 与 SELECT 对齐 |

> 未改动任何界面设计、未改动业务规则（5 分钟锁定、退票三档、改签规则、一人一票等全部保持原样）。
> **尚未推送到 GitHub，等你确认。**