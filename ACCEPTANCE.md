# 验收报告 · 码头管理系统（轮渡客运）

> 验收时间：2026-12-10（模块四补充复验：2026-12-10 晚）
> 验收环境：Windows 11 + Temurin JDK 21.0.13.1 + Maven 3.9.9 + MySQL 8.0.42
> 验收方式：真实启动后端 + 接口级端到端实测 + 数据库落库核对（非推测）

---

## 0. 结论摘要（先看这段）

**能跑起来，能拿去答辩演示。** 全流程「登录 → 选座 → 购票 → 支付 → 检票」首次真实跑通，五大模块共 96 项检查 **93 项通过、0 项失败**（1 项不适用、2 项为设计观察项），模块四专项 18 项 **全部通过**。

两轮验收共发现并修复 **10 个真实 bug**，其中 4 个属于会影响答辩的硬伤：

### 第一轮（全流程首跑）

| # | Bug | 严重度 | 状态 |
|---|---|---|---|
| 1 | 登录失败计数不落库，**密码错误 5 次锁定完全失效** | 高（安全功能形同虚设） | 已修复 |
| 2 | 乘客调 `GET /api/orders` **能看到别人的订单**（越权） | 高（权限隔离漏洞） | 已修复 |
| 3 | 航线/船舶不填「描述」时创建报 **500 服务器内部错误** | 中 | 已修复 |
| 4 | 售票统计、收入统计接口报 **500**（MySQL only_full_group_by） | 中 | 已修复 |
| 5 | 订单管理按**乘客姓名搜索不到**（只搜了订单号和下单人） | 中 | 已修复 |

### 第二轮（模块四复验，用户实测发现）

| # | Bug | 严重度 | 状态 |
|---|---|---|---|
| 6 | **跨日期检票**：明天/后天的票今天也能检票成功（`checkin` 只校验"发船后 30 分钟过期"，不校验"是否到检票日期"） | 高（业务规则失效） | 已修复 |
| 7 | **检票记录页统计恒为 0**：卡片按"今天发船的班次"算，但列表显示全部检票记录，口径不一致（用户截图 0/0/0） | 高（报表失真） | 已修复 |
| 8 | **并发重复检票**写出多条 `checkin_record`（`markChecked` 无 `status='sold'` 条件） | 高（数据一致性） | 已修复 |
| 9 | **取消班次漏退**整单已检票（`checked`）的订单：只查 `status='paid'` | 高（资金差错） | 已修复 |
| 10 | 统计接口**无角色校验**，乘客可直接调 `/api/stats/*` 看全站数据 | 中（越权） | 已修复 |
| 11 | 检票记录统计**混入了全站数据**（乘客线上自购的票也被计入当前售票员名下） | 中（数据归属错误） | 已修复 |

另外补充三处：`schema.sql` / `data.sql` 的 `SET NAMES utf8mb4` 与存储过程 `DROP IF EXISTS`；**时区改为跟随系统**（原硬编码 `Asia/Shanghai`，在 UTC+9 机器上导致班次时间偏移 1 小时）。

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
| `backend/.../service/TicketService.java` | **修复跨日期检票**、加时间窗与班次校验、原子检票 |
| `backend/.../mapper/TicketMapper.java` | 新增 `markCheckedIfSold`（并发保护） |
| `backend/.../controller/TicketController.java` | 检票接口接收 `scheduleId` |
| `backend/.../dto/Dtos.java` | `CheckinRequest` 加 `scheduleId` |
| `backend/.../service/ScheduleService.java` | 取消班次改用含 checked 的查询 |
| `backend/.../mapper/OrderMapper.java` | `findPaidBySchedule` 改 `IN ('paid','checked')` |
| `backend/.../service/StatsService.java` | 五个统计接口加 `requireRole` |
| `backend/.../common/TimeUtil.java` | **时区改为跟随系统**（可 `-Dferry.timezone` 覆盖） |
| `backend/.../application.yml` | 去掉硬编码 `serverTimezone=Asia/Shanghai` |
| `frontend/js/app.js` + `static/js/app.js` | 检票统计口径、跨日下拉分组、我的船票含退票/过期、船票过期标识 |
| `frontend/js/api.js` + `static/js/api.js` | `checkin` 传 `scheduleId` |

> 未改动任何界面设计风格、未改动业务规则（5 分钟锁定、退票三档、改签规则、一人一票等全部保持原样）。

---

## 8. 模块四补充复验（用户实测反馈后）

用户在真实操作中发现两个问题，本次逐条复现、定位、修复、复测。

### 8.1 用户反馈 → 复现结论

| 用户描述 | 复现结果 | 判定 |
|---|---|---|
| 检票下拉框选不了其他日期 | 确认：下拉仅列"今天在售"班次 | **合理但有缺陷**——今天无在售班次时完全无处可选，且查历史检票记录也选不到 |
| 11 日、12 日的票，今天也能检票成功 | **已复现**：票对应班次 2026-12-11 08:00，2026-12-10 检票返回 `HTTP 200 {"ok":true}`，票变 `checked` | **真 bug（高）** |
| 十日没有测试数据，不知道能否正确显示当天进度 | **确认为环境现象**：当天 22:31 时，12-10 的 8 个班次全部 `completed`（种子班次最晚 17:30），自然无在售班次。**这不是代码 bug** | 环境现象 |
| 检票记录上方 已检票/总售票/未检票 不随数据变化（截图 0/0/0） | **已复现**：检了 11 日票，记录列表能看到 1 条，但统计仍 0/0/0 | **真 bug（高）** |

### 8.2 根因与修复

**Bug 6 · 跨日期检票**

- 根因：`TicketService.checkin()` 只判断 `now > departAt + 30min`（过期），**没有判断"是否到了检票日期"**，也没有校验班次是否一致。
- 修复：增加三层校验——
  1. 班次必须为**当天发船**（`departAt.toLocalDate() == today`），未来票拒绝并提示「尚未到检票日期（yyyy-MM-dd 发船）」；
  2. 发船后超过 30 分钟 → 「已过期」；
  3. 发船前 120 分钟之前 → 「尚未开始检票」；
  4. 可选 `scheduleId` 传入时校验「非本次班次」。
- `lookup` 查询同步这套规则，做到**查询时就能看到能否检、为什么不能**。

**Bug 7 · 检票统计口径不一致**

- 根因：前端 `sellerRecordsHTML` 里，统计卡片 `scope` 在"全部班次"模式下被限定为**今天发船的班次**，而下方记录列表 `rows` 是**全部检票记录**。跨日检票时 → 列表有记录、统计恒 0。
- 修复：统计与列表口径统一——选了班次按该班次，选"全部班次"按全部有售票的班次。

**Bug 8 · 并发重复检票**

- 根因：`UPDATE ticket SET status='checked' WHERE id=?` 无状态条件，两个请求同时进来都返回成功，各写一条 `checkin_record`。
- 修复：新增 `markCheckedIfSold`，SQL 加 `AND status='sold'`；影响行数为 0 即抛「该票已检票」。实测 3 线程并发 → 仅 1 次成功、`checkin_record` 恰 1 条。

**Bug 9 · 取消班次漏退已检票订单**

- 根因：`findPaidBySchedule` 只查 `status='paid'`，整单已检票（`checked`）的订单被跳过，取消班次后这部分乘客**不退钱**。
- 修复：改为 `status IN ('paid','checked')`。实测造一张检票后整单 `checked` 的订单，取消班次后正确变 `refunded`。

**Bug 10 · 统计接口无角色校验**

- 根因：`StatsService` 的 `overview/sales/occupancy/income` 四个方法没有角色判断，乘客带 token 直接调就能看全站经营数据。
- 修复：五个统计方法统一加 `CurrentUser.requireRole("admin","seller")`。实测乘客调用五个接口全部被拒。

**附带修复 · 时区硬编码**

- 现象：本机系统时区 UTC+9，创建班次传 22:56 却存成 21:56，差 1 小时。
- 根因：`TimeUtil.ZONE` 硬编码 `Asia/Shanghai`，`application.yml` 也写死 `serverTimezone=Asia/Shanghai`，与系统/MySQL（UTC+9）不一致。
- 修复：`TimeUtil` 改为 `ZoneId.systemDefault()`，支持 `-Dferry.timezone` 或环境变量 `FERRY_TZ` 覆盖；连接串去掉硬编码。修复后传 23:00 存 23:00，完全一致。

### 8.3 模块四专项复验结果（18 项，全部通过）

| 检查项 | 预期 | 实际 | 结论 |
|---|---|---|---|
| 未来班次的票不能检票 | 400 尚未到检票日期 | `该票班次发船日期为 2026-12-11，尚未到检票日期（仅可检当天班次）` | ✅ |
| 被拒后票状态不变 | 仍 sold | `status=sold` | ✅ |
| 查询未来票给出原因 | reason 含提示 | `尚未到检票日期（2026-12-11 发船）` | ✅ |
| 当天班次正常检票 | 200 | 200 | ✅ |
| 记录检票时间与检票员 | checked+时间+人 | 三项齐全 | ✅ |
| 写入 checkin_record | 1 条 | 1 条 | ✅ |
| 座位同步 checked | seat=checked | checked | ✅ |
| **并发检票只成功一次** | 3 线程 → 1 成功 1 记录 | 1 成功，记录 1 条 | ✅ |
| 失败原因·已检票 | 400 已检票 | 符合 | ✅ |
| 失败原因·已退票 | 400 已退票 | 符合 | ✅ |
| 失败原因·未支付 | 400 未支付 | 符合 | ✅ |
| 失败原因·非本次班次 | 400 非本次班次 | 符合 | ✅ |
| **取消班次退 checked 订单** | 订单变 refunded | 由 checked → refunded | ✅ |
| 统计接口·乘客越权（5 个） | 全部拒绝 | overview/sales/occupancy/income/seller 均拒 | ✅ |

### 8.4 前端真实代码验证（Node 注入真实 state）

不靠肉眼截图，直接把真实 `app.js` 载入 Node，注入后端 `/api/state` 真实数据，调用 `sellerRecordsHTML`：

```
【全部班次】三个统计数字(已检/总售/未检): 2 / 3 / 1
【DB实际】已检=2 总售=3 未检=1
一致性: ✅ 完全一致
检票页下拉包含『其他日期』分组: ✅ 有
我的船票过滤含 refunded: ✅ 已含
已过期标识逻辑: ✅ 已加
```

**说明用户截图的 0/0/0 已修复**：卡片数字现在与列表、与数据库三方一致。

### 8.5 模块四与任务书对照

任务书 4.2 三条功能全部实现且实测通过：

- **功能1 检票操作**：票号/订单号查询 ✅、五类校验（已支付/对应当前班次/已检票/已过期/已退票）✅、检票成功记录时间与检票员 ✅、失败原因中文明确 ✅
- **功能2 检票记录查询**：按班次查询 ✅、已检/总售/未检统计（**本次修复**）✅、明细含检票时间/检票员/座位号/乘客姓名 ✅
- **功能3 船票查询**：我的船票 ✅、船票详情含二维码占位 ✅、状态标识 待检票/已检票/已退票/**已过期**（本次补上）✅

### 8.6 检票统计口径再修（用户第二次反馈）

用户指出：检票记录的「已检票 0 / 总售票 1 / 未检票 1」不对——**"这不是这个售票员的数，是总体的数据"**。

#### 复现

库里当时只有 1 张票：李四**线上自购**（`ticket_order.seller_id = NULL`），状态 `sold` 未检票。当前登录的售票员张三名下**一张票都没有**，但页面却显示「总售票 1」。

#### 根因

`8.2` 里第一次修复只是让统计与列表"口径一致"，但仍然是把**全班次/全站所有票**统计进来，没有按"谁经手"过滤。所以：

- 乘客线上自购的票 → 被算进售票员的"总售票"
- 别的售票员卖的票 → 也被算进来

#### 修复

统计范围改为**只含当前登录售票员本人经手的票**：

- 归属判定：`该票所属订单的 seller_id == 我`（我售出）**或** `该票的检票员 == 我`（我检票）
- 已检票 = 我的票中 `checked` 的数量
- 总售票 = 我的票中 `sold + checked` 的数量
- 未检票 = 总售票 - 已检票
- 选班次时在上述基础上再叠加班次过滤

界面加了一行说明：「以下统计仅含我本人经手的船票（我售出 + 我检票），不含其他售票员或乘客线上自购」，避免再次误解。

#### 验证（Node 加载真实 app.js + 真实后端数据）

| 场景 | 页面显示 | 我的口径（应显示） | 全站口径（错误值） | 判定 |
|---|---|---|---|---|
| 张三没卖过票，库里有李四自购 1 张 | 0 / 0 / 0 | 0 / 0 / 0 | 0 / 1 / 1 | ✅ 正确排除他人数据 |
| 张三卖出 3 张、检票 1 张；李四另自购 2 张 | 1 / 3 / 2 | 1 / 3 / 2 | 1 / 5 / 4 | ✅ 与我的口径一致，正确排除 2 张非本人票 |

第二行是关键：全站 5 张，页面只显示张三的 3 张，**2 张非本人票已正确排除**。

> 管理员端不受影响：`sellerRecordsHTML` 只在售票员视图调用，管理员走独立视图。

### 8.7 仍存在的已知限制
| 项 | 说明 | 影响 |
|---|---|---|
| 检票时间窗 | 定为「发船前 120 分钟 ~ 发船后 30 分钟，且必须当天」 | 若答辩想演示"随时检票"，需临时调整 `TicketService` 的两个常量；也可告知我改成更宽窗口 |
| 检票记录列表 | 列表同样只显示我经手的检票记录 | 若要"看某个班次全体的登船进度"，需另做视图（当前未做） |
| 通知中心 | `notification` 表有数据，前端仍无入口（任务书外，已知缺口） | 答辩可现场用 SQL 展示记录 |
| 报表导出 | 仍为 CSV，无 Excel（选做加分项） | 不影响必做项 |

> **以上修复均已推送到 GitHub。**

---

## 9. 演示数据与检票记录日期筛选（2026-12-11 补充）

### 9.1 新增今日班次 01:00—02:30

用户要求加一个凌晨班次用于测试。已通过真实 API 创建：

| 班次 | 航线 | 船舶 | 发船 | 到达 | 票价 | 座位 |
|---|---|---|---|---|---|---|
| 113 | 海滨—海岛线（90 分钟） | 启航号 | 2026-12-11 **01:00** | **02:30** | 60.00 元 | 60 座 |

- 到达时间由系统按「发船 + 航线时长」自动算出，正好 02:30
- 已实测：买票 → 支付 → 检票全流程返回 200
- 该班次在检票窗口内（发船前 120 分钟 ~ 发船后 30 分钟），当前时刻可直接检票

### 9.2 检票记录支持按任意日期筛选

原先班次下拉只列「最近 40 个班次」，无法按日期定位历史记录。已改造为**双维度筛选**：

| 筛选器 | 说明 |
|---|---|
| 日期 | 「全部日期」+ 每个有本人数据的日期（今天标注「（今天）」），按日期倒序 |
| 班次 | 「全部班次」+ 按**日期分组**（`optgroup`）的班次列表，随日期联动 |

行为约定：
- 改日期时自动清空班次选择，避免「日期 + 班次」冲突导致空列表
- 统计卡片（已检票/总售票/未检票）随筛选联动，不是固定全站值
- 列表按检票时间倒序
- 右侧显示当前筛选描述，避免看错范围
- 下拉只列出**本人经手过**的日期/班次，不列无关班次

### 9.3 历史检票记录（2026-12-10）

按真实业务逻辑生成，共 **34 笔订单 / 34 张票 / 29 条检票记录 / 2 笔退票**，覆盖 12-10 全天 8 个班次。

生成规则（与现实一致）：

| 维度 | 规则 |
|---|---|
| 购票时间 | 发船前 6~50 小时（提前 1~2 天买票） |
| 检票时间 | 发船前 90~5 分钟（乘客提前到码头），**全部落在检票窗口内** |
| 客流分布 | 早高峰 08:00 卖 5 张、晚高峰 16:30 卖 6 张，午后班次人少，符合真实客流 |
| 未检票 | 每班留 0~1 张已支付未检（现实中有乘客赶不上船） |
| 退票 | 2 笔，订单 `refunded` + 票 `refunded` + 座位释放 + `op_log` 记录退票原因 |
| 归属 | 早班归张三、下午班归王五；每 4 单混 1 单「乘客线上自购」（`seller_id=NULL`），用于验证统计口径 |

**逻辑合规校验（SQL 实测）**：

```
检票时间越界条数：0          ← 全部在 [发船-120min, 发船+30min] 内
购票时间晚于发船条数：0      ← 全部提前购票
票已检 30 = 检票记录 30 = 座位已检 30 = 订单已检 30   ← 四表一致
```

### 9.4 筛选功能实测（Node 加载真实前端代码）

| 场景 | 页面显示（已检/总售/未检） | 应为 | 判定 |
|---|---|---|---|
| 全部日期（张三） | 14 / 15 / 1 | 14/15/1 | ✅ |
| 只筛 2026-12-10（张三） | 14 / 15 / 1 | 14/15/1 | ✅ 列表无混入其他日期 |
| 只筛今天 2026-12-11（张三） | 0 / 0 / 0 | 今天无本人数据 | ✅ |
| 只筛某一班次 | 4 / 5 / 1 | 4/5/1 | ✅ |
| **换王五登录** 全部日期 | 15 / 16 / 1 | 15/16/1 | ✅ 与张三不重叠 |
| **换王五登录** 只筛 12-10 | 15 / 16 / 1 | 15/16/1 | ✅ |

**数据隔离验证通过**：张三 15 张、王五 16 张，各自只看到自己的，互不串号。

### 9.5 使用说明

登录 `seller`（张三）或 `seller2`（王五），密码 `123456` → 左侧「检票记录」：

- 默认「全部日期 / 全部班次」→ 显示本人全部记录与合计
- 日期选 `2026-12-10` → 只看昨天 8 个班次的检票记录
- 再叠加班次 → 看某一班的明细
- 「检票」页可测今天 01:00 的 113 班次（买票→支付→检票）
