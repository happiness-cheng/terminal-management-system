# database/ —— MySQL 8 建库与种子数据

## 建库

```bash
mysql -u root -p < schema.sql
mysql -u root -p ferry_db < data.sql
```

或进入 mysql 后：

```sql
source schema.sql;
source data.sql;
```

先执行 `schema.sql`（建库 + 建表 + 视图 + 存储过程），再执行 `data.sql`（种子数据）。
`data.sql` 开头会清空种子表后重插，重复执行是安全的；订单始终为 0 条。

## 数据库账号

后端用的不是 root，建一个专用账号：

```sql
CREATE USER 'ferry'@'localhost' IDENTIFIED BY 'ferry123';
GRANT ALL PRIVILEGES ON ferry_db.* TO 'ferry'@'localhost';
FLUSH PRIVILEGES;
```

后端 `backend/src/main/resources/application.yml` 里的数据库连接就配这个账号
（用户名 `ferry`，密码 `ferry123`，库 `ferry_db`）。

## 表清单

| 表 | 说明 |
| --- | --- |
| `sys_user` | 用户（admin / seller / passenger），登录失败 5 次锁定 10 分钟（`fail_count` / `locked_until`） |
| `route` | 航线（逻辑删除 `is_deleted`） |
| `ship` | 船舶（逻辑删除） |
| `ship_seat` | 船舶座位，第一层座位：船的固定座位图，每行 10 座 |
| `schedule` | 班次（draft / selling / departed / completed / cancelled，逻辑删除） |
| `schedule_seat` | 班次座位，第二层座位：每班从 `ship_seat` 复制一份，状态 available / locked / sold / checked |
| `ticket_order` | 订单（pending / paid / cancelled / refunded / checked / changed） |
| `ticket` | 船票（一票一位乘客一座位） |
| `checkin_record` | 检票记录 |
| `op_log` | 操作日志（refund / change / cancel） |
| `notification` | 通知记录（取消班次等事件写入此表） |
| `user_session` | 登录会话，`token` 为主键，对应请求头 `X-Token` |

## 视图

- `v_schedule_sales`：每班售票情况——航线、船舶、发船时间、票价、总座位数、
  已售数（`sold` + `checked`）、已检数、上座率（已售 / 总座位 × 100%，保留 2 位小数）。
- `v_seller_performance`：售票员业绩——已支付 / 已检票订单数、船票数、总金额；
  0 单的售票员也列出（0 / 0 / 0）。

## 存储过程

- `sp_expire_pending_orders()`：把 `expire_at` 已过且 `status='pending'` 的订单改
  `cancelled`，对应船票改 `cancelled`，对应 `schedule_seat`（仅 `order_id`
  指向该订单的行）改回 `available`。仅持锁未下单的座位不受影响。
  调用：`CALL sp_expire_pending_orders();`
  自动定时执行见 `schema.sql` 末尾的事件调度器注释（默认不开启）。

## 种子数据（`data.sql`）

9 用户（密码均为 `123456`，salt 均为 `ferry`）、4 航线、4 船、360 船舶座位、
112 班次（执行日当天起 14 天 × 每天 8 班；第 11 天起每天 11:00 / 15:30 两班为
`draft`，其余 `selling`）、10640 班次座位、0 订单。

行数验证：

```sql
SELECT COUNT(*) FROM ship_seat;      -- 360
SELECT COUNT(*) FROM schedule;       -- 112
SELECT COUNT(*) FROM schedule_seat;  -- 10640
SELECT COUNT(*) FROM ticket_order;   -- 0
```
