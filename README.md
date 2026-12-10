# 码头管理系统 · 轮渡客运

轮渡码头客运管理系统：管理员、售票员、乘客三端，航线 / 船舶 / 班次 / 售票订单 /
检票 / 统计报表全流程。前端是原版界面，后端是 Spring Boot + MyBatis + MySQL 8，
数据存数据库，不再用 localStorage。

## 技术栈

- 后端：Spring Boot 3 + MyBatis + MySQL 8
- 前端：原版 `index.html` / `css/style.css` / `js/app.js`（无构建），数据层
  `frontend/js/api.js` 用同步 XMLHttpRequest 调后端 `/api`
- 为什么选 MyBatis：SQL 写在 Mapper 里直观，分页 / 联表 / 聚合 SQL 对数据库
  课程考核友好——考核要看的 SQL 都在 Mapper 里，不藏在框架自动生成的语句后。

## 目录结构

```
ferry-terminal-management-system/
├── backend/    # Spring Boot 后端（src/main/resources/static 提供前端静态文件）
├── database/   # schema.sql（建库建表、视图、存储过程）、data.sql（种子数据）、README.md
└── frontend/   # 前端源码：index.html、css/style.css、js/app.js（原版）、js/api.js（接后端）
```

## 怎么跑

1. MySQL 建库并导入种子数据，再建 `ferry` 账号（详见 `database/README.md`）：

   ```bash
   mysql -u root -p < database/schema.sql
   mysql -u root -p ferry_db < database/data.sql
   ```

2. 改 `backend/src/main/resources/application.yml` 里的数据库密码（账号 `ferry` /
   密码 `ferry123`，库 `ferry_db`）。
3. 启动后端：

   ```bash
   cd backend && mvn spring-boot:run
   ```

4. 打开 http://localhost:8080

## 演示账号（密码均为 123456）

| 账号 | 姓名 | 角色 |
| --- | --- | --- |
| admin | 管理员 | 管理员 |
| seller | 张三 | 售票员 |
| seller2 | 王五 | 售票员 |
| passenger | 李四 | 乘客 |
| wangxm | 王小明 | 乘客 |
| liuyang | 刘洋 | 乘客 |
| chenjing | 陈静 | 乘客 |
| yangfan | 杨帆 | 乘客 |
| zhaolei | 赵磊 | 乘客 |

种子数据的身份证号、手机号均为明显虚构的占位值（如 110000200001010001、13800000001），不是真实个人信息。

## 功能清单

- 乘客端：港口 + 日期查班次、图形选座（每行 10 座、最多 5 张）、填乘客信息、
  下单待支付倒计时、模拟支付、船票卡（伪二维码 + 虚线票根）、订单取消 / 退票 /
  改签、个人中心（改姓名手机号、改密码）
- 售票员端：检票（票号 / 订单号查询、校验、确认检票、已检票印章）、售票（直接出票、
  无支付）、检票记录（12 条 / 页）、我的业绩；F2 切售票、F3 切检票
- 管理后台：数据概览（今日指标 + 近 7 日售票趋势 SVG 折线图 + 今日班次表）、
  航线 / 船舶 / 班次 / 用户管理（筛选 + 表格 + 12 条 / 页 + 新增 / 编辑弹窗 +
  删除确认）、班次批量生成 / 发布 / 取消（自动全额退票）、订单管理、统计报表
  （售票 / 上座率 / 收入 / 售票员业绩四页签、CSV 导出）
- 业务规则：航线 / 船舶逻辑删除（`is_deleted`）；座位两层（`ship_seat` 船的固定
  座位图 + `schedule_seat` 每班一份）；选座 5 分钟预锁（`POST /api/seats/hold`，
  失败停留在座位步）；下单待支付超时释放（`sp_expire_pending_orders`）；
  一人一班次限购一张；退票发船前 2 小时以上全额、2 小时内扣 20%、发船后不可退；
  改签仅已支付未检票且发船前 1 小时以上；取消班次自动全额退票并写通知记录；
  登录失败 5 次锁定 10 分钟；删除航线 / 船舶有未完成班次时禁止；新增班次校验
  船舶时间冲突并自动计算到达时间；下单 / 支付 / 改签走事务，防并发超卖

## 已知缺口

- 选座 3 分钟预锁已改为 5 分钟统一锁定并实现 hold 接口（`POST /api/seats/hold`，
  前端选座步先调，失败停留在座位步）。
- 取消班次通知已记录到 `notification` 表，但前端暂无通知中心入口。

## API 摘要

token 放请求头 `X-Token`，业务错误 HTTP 400 返回 `{ message: "中文..." }`，
日期全部 epoch 毫秒。登录 / 注册 / 状态 / 班次 / 订单 / 检票接口见
`backend/` 的 Controller 与 Mapper（契约：`POST /api/auth/login`、
`GET /api/state`、`POST /api/orders`、`POST /api/checkins` 等）。
