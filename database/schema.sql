-- 码头管理系统 · 轮渡客运 —— 数据库结构（MySQL 8）
SET NAMES utf8mb4;
-- 执行：mysql -u root -p < schema.sql
-- 表名 / 列名与后端 API 契约一致（驼峰字段 <-> 下划线列名的映射由后端 MyBatis 负责）。

CREATE DATABASE IF NOT EXISTS ferry_db CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
USE ferry_db;

-- 用户（含管理员 / 售票员 / 乘客；salt 固定为 'ferry'，password_hash = SHA-256("ferry:" + 密码)）
CREATE TABLE IF NOT EXISTS sys_user (
  id BIGINT AUTO_INCREMENT PRIMARY KEY,
  username VARCHAR(32) NOT NULL UNIQUE,
  password_hash VARCHAR(128) NOT NULL,
  salt VARCHAR(32) NOT NULL,
  name VARCHAR(32) NOT NULL,
  phone VARCHAR(11) NOT NULL,
  id_card VARCHAR(18) NOT NULL,
  role ENUM('admin', 'seller', 'passenger') NOT NULL DEFAULT 'passenger',
  status ENUM('active', 'disabled') NOT NULL DEFAULT 'active',
  fail_count INT NOT NULL DEFAULT 0,
  locked_until DATETIME NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CHECK (phone REGEXP '^1[0-9]{10}$'),
  CHECK (CHAR_LENGTH(id_card) = 18)
);

-- 航线（逻辑删除：is_deleted = 1）
CREATE TABLE IF NOT EXISTS route (
  id BIGINT AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(64) NOT NULL,
  from_port VARCHAR(32) NOT NULL,
  to_port VARCHAR(32) NOT NULL,
  duration_min INT NOT NULL,
  description VARCHAR(255) NOT NULL DEFAULT '',
  is_deleted TINYINT NOT NULL DEFAULT 0,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uk_route_ports_name (from_port, to_port, name),
  CHECK (duration_min > 0),
  CHECK (from_port <> to_port)
);

-- 船舶（逻辑删除）
CREATE TABLE IF NOT EXISTS ship (
  id BIGINT AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(64) NOT NULL,
  seat_count INT NOT NULL,
  type ENUM('普通船', '高速船', '豪华船') NOT NULL,
  description VARCHAR(255) NOT NULL DEFAULT '',
  is_deleted TINYINT NOT NULL DEFAULT 0,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CHECK (seat_count > 0 AND seat_count <= 200)
);

-- 船舶座位（第一层座位：船的固定座位图，每行 10 座，A1..A10、B1..）
CREATE TABLE IF NOT EXISTS ship_seat (
  id BIGINT AUTO_INCREMENT PRIMARY KEY,
  ship_id BIGINT NOT NULL,
  seat_label VARCHAR(8) NOT NULL,
  row_label CHAR(1) NOT NULL,
  seat_no INT NOT NULL,
  UNIQUE KEY uk_ship_seat (ship_id, seat_label),
  CONSTRAINT fk_ship_seat_ship FOREIGN KEY (ship_id) REFERENCES ship (id)
    ON UPDATE CASCADE ON DELETE RESTRICT
);

-- 班次（逻辑删除；draft 待发布 / selling 售票中 / departed 已发船 / completed 已完成 / cancelled 已取消）
CREATE TABLE IF NOT EXISTS schedule (
  id BIGINT AUTO_INCREMENT PRIMARY KEY,
  route_id BIGINT NOT NULL,
  ship_id BIGINT NOT NULL,
  depart_at DATETIME NOT NULL,
  arrive_at DATETIME NOT NULL,
  price_cents INT NOT NULL,
  status ENUM('draft', 'selling', 'departed', 'completed', 'cancelled') NOT NULL DEFAULT 'draft',
  is_deleted TINYINT NOT NULL DEFAULT 0,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CHECK (price_cents > 0),
  CHECK (arrive_at > depart_at),
  INDEX idx_schedule_route_depart (route_id, depart_at),
  INDEX idx_schedule_ship_depart (ship_id, depart_at),
  CONSTRAINT fk_schedule_route FOREIGN KEY (route_id) REFERENCES route (id)
    ON UPDATE CASCADE ON DELETE RESTRICT,
  CONSTRAINT fk_schedule_ship FOREIGN KEY (ship_id) REFERENCES ship (id)
    ON UPDATE CASCADE ON DELETE RESTRICT
);

-- 班次座位（第二层座位：每个班次从 ship_seat 复制一份，状态机 available / locked / sold / checked）
CREATE TABLE IF NOT EXISTS schedule_seat (
  id BIGINT AUTO_INCREMENT PRIMARY KEY,
  schedule_id BIGINT NOT NULL,
  ship_seat_id BIGINT NOT NULL,
  seat_label VARCHAR(8) NOT NULL,
  status ENUM('available', 'locked', 'sold', 'checked') NOT NULL DEFAULT 'available',
  locked_until DATETIME NULL,
  locked_by BIGINT NULL,
  order_id BIGINT NULL,
  UNIQUE KEY uk_schedule_seat (schedule_id, seat_label),
  INDEX idx_sseat_status (schedule_id, status),
  CONSTRAINT fk_sseat_schedule FOREIGN KEY (schedule_id) REFERENCES schedule (id)
    ON UPDATE CASCADE ON DELETE CASCADE,
  CONSTRAINT fk_sseat_ship_seat FOREIGN KEY (ship_seat_id) REFERENCES ship_seat (id)
    ON UPDATE CASCADE ON DELETE RESTRICT
);

-- 订单
CREATE TABLE IF NOT EXISTS ticket_order (
  id BIGINT AUTO_INCREMENT PRIMARY KEY,
  order_no VARCHAR(32) NOT NULL UNIQUE,
  user_id BIGINT NOT NULL,
  seller_id BIGINT NULL,
  schedule_id BIGINT NOT NULL,
  total_cents INT NOT NULL,
  status ENUM('pending', 'paid', 'cancelled', 'refunded', 'checked', 'changed') NOT NULL DEFAULT 'pending',
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  paid_at DATETIME NULL,
  expire_at DATETIME NULL,
  CHECK (total_cents >= 0),
  INDEX idx_order_user (user_id, created_at),
  INDEX idx_order_schedule (schedule_id, status),
  CONSTRAINT fk_order_user FOREIGN KEY (user_id) REFERENCES sys_user (id)
    ON UPDATE CASCADE ON DELETE RESTRICT,
  CONSTRAINT fk_order_seller FOREIGN KEY (seller_id) REFERENCES sys_user (id)
    ON UPDATE CASCADE ON DELETE SET NULL,
  CONSTRAINT fk_order_schedule FOREIGN KEY (schedule_id) REFERENCES schedule (id)
    ON UPDATE CASCADE ON DELETE RESTRICT
);

-- 船票（一张票对应一个座位、一位乘客）
CREATE TABLE IF NOT EXISTS ticket (
  id BIGINT AUTO_INCREMENT PRIMARY KEY,
  ticket_no VARCHAR(32) NOT NULL UNIQUE,
  order_id BIGINT NOT NULL,
  schedule_id BIGINT NOT NULL,
  schedule_seat_id BIGINT NULL,
  seat_label VARCHAR(8) NOT NULL,
  passenger_name VARCHAR(32) NOT NULL,
  id_card VARCHAR(18) NOT NULL,
  phone VARCHAR(11) NOT NULL,
  price_cents INT NOT NULL,
  status ENUM('locked', 'sold', 'checked', 'refunded', 'cancelled') NOT NULL DEFAULT 'locked',
  checked_at DATETIME NULL,
  checker_id BIGINT NULL,
  INDEX idx_ticket_schedule (schedule_id, status),
  INDEX idx_ticket_idcard (schedule_id, id_card),
  CONSTRAINT fk_ticket_order FOREIGN KEY (order_id) REFERENCES ticket_order (id)
    ON UPDATE CASCADE ON DELETE CASCADE,
  CONSTRAINT fk_ticket_schedule FOREIGN KEY (schedule_id) REFERENCES schedule (id)
    ON UPDATE CASCADE ON DELETE RESTRICT,
  CONSTRAINT fk_ticket_sseat FOREIGN KEY (schedule_seat_id) REFERENCES schedule_seat (id)
    ON UPDATE CASCADE ON DELETE SET NULL,
  CONSTRAINT fk_ticket_checker FOREIGN KEY (checker_id) REFERENCES sys_user (id)
    ON UPDATE CASCADE ON DELETE SET NULL
);

-- 检票记录
CREATE TABLE IF NOT EXISTS checkin_record (
  id BIGINT AUTO_INCREMENT PRIMARY KEY,
  ticket_id BIGINT NOT NULL,
  checker_id BIGINT NOT NULL,
  checked_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_checkin_ticket (ticket_id),
  CONSTRAINT fk_checkin_ticket FOREIGN KEY (ticket_id) REFERENCES ticket (id)
    ON UPDATE CASCADE ON DELETE CASCADE,
  CONSTRAINT fk_checkin_checker FOREIGN KEY (checker_id) REFERENCES sys_user (id)
    ON UPDATE CASCADE ON DELETE RESTRICT
);

-- 操作日志（退票 / 改签 / 取消）
CREATE TABLE IF NOT EXISTS op_log (
  id BIGINT AUTO_INCREMENT PRIMARY KEY,
  type ENUM('refund', 'change', 'cancel') NOT NULL,
  order_id BIGINT NULL,
  amount_cents INT NOT NULL DEFAULT 0,
  reason VARCHAR(255) NOT NULL DEFAULT '',
  operator_id BIGINT NOT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_log_order FOREIGN KEY (order_id) REFERENCES ticket_order (id)
    ON UPDATE CASCADE ON DELETE SET NULL,
  CONSTRAINT fk_log_operator FOREIGN KEY (operator_id) REFERENCES sys_user (id)
    ON UPDATE CASCADE ON DELETE RESTRICT
);

-- 通知记录（取消班次等事件写入此表；前端暂无通知中心入口，见根 README 已知缺口）
CREATE TABLE IF NOT EXISTS notification (
  id BIGINT AUTO_INCREMENT PRIMARY KEY,
  user_id BIGINT NOT NULL,
  order_id BIGINT NULL,
  schedule_id BIGINT NULL,
  type VARCHAR(32) NOT NULL,
  content VARCHAR(255) NOT NULL,
  is_read TINYINT NOT NULL DEFAULT 0,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_notif_user (user_id, is_read),
  CONSTRAINT fk_notif_user FOREIGN KEY (user_id) REFERENCES sys_user (id)
    ON UPDATE CASCADE ON DELETE CASCADE,
  CONSTRAINT fk_notif_order FOREIGN KEY (order_id) REFERENCES ticket_order (id)
    ON UPDATE CASCADE ON DELETE SET NULL,
  CONSTRAINT fk_notif_schedule FOREIGN KEY (schedule_id) REFERENCES schedule (id)
    ON UPDATE CASCADE ON DELETE SET NULL
);

-- 登录会话（token 即主键，X-Token 请求头传的就是它）
CREATE TABLE IF NOT EXISTS user_session (
  token VARCHAR(128) PRIMARY KEY,
  user_id BIGINT NOT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  expires_at DATETIME NOT NULL,
  INDEX idx_session_user (user_id),
  CONSTRAINT fk_session_user FOREIGN KEY (user_id) REFERENCES sys_user (id)
    ON UPDATE CASCADE ON DELETE CASCADE
);

-- ============ 视图 ============

-- 班次售票视图：每班总座位数 / 已售 / 已检 / 上座率
CREATE OR REPLACE VIEW v_schedule_sales AS
SELECT
  s.id AS schedule_id,
  r.name AS route_name,
  r.from_port AS from_port,
  r.to_port AS to_port,
  sh.name AS ship_name,
  s.depart_at AS depart_at,
  s.price_cents AS price_cents,
  sh.seat_count AS total_seats,
  COALESCE(SUM(ss.status IN ('sold', 'checked')), 0) AS sold_count,
  COALESCE(SUM(ss.status = 'checked'), 0) AS checked_count,
  ROUND(COALESCE(SUM(ss.status IN ('sold', 'checked')), 0) * 100.0 / NULLIF(sh.seat_count, 0), 2) AS occupancy_rate
FROM schedule s
JOIN route r ON r.id = s.route_id
JOIN ship sh ON sh.id = s.ship_id
LEFT JOIN schedule_seat ss ON ss.schedule_id = s.id
WHERE s.is_deleted = 0
GROUP BY s.id, r.name, r.from_port, r.to_port, sh.name, s.depart_at, s.price_cents, sh.seat_count;

-- 售票员业绩视图：已支付 / 已检票订单计入业绩（含 0 单的售票员）
CREATE OR REPLACE VIEW v_seller_performance AS
SELECT
  u.id AS seller_id,
  u.name AS seller_name,
  COALESCE(os.sold_orders, 0) AS sold_orders,
  COALESCE(ts.sold_tickets, 0) AS sold_tickets,
  COALESCE(os.total_amount_cents, 0) AS total_amount_cents
FROM sys_user u
LEFT JOIN (
  SELECT seller_id, COUNT(*) AS sold_orders, SUM(total_cents) AS total_amount_cents
  FROM ticket_order
  WHERE seller_id IS NOT NULL AND status IN ('paid', 'checked')
  GROUP BY seller_id
) os ON os.seller_id = u.id
LEFT JOIN (
  SELECT o.seller_id AS seller_id, COUNT(t.id) AS sold_tickets
  FROM ticket_order o
  JOIN ticket t ON t.order_id = o.id
  WHERE o.seller_id IS NOT NULL AND o.status IN ('paid', 'checked') AND t.status IN ('sold', 'checked')
  GROUP BY o.seller_id
) ts ON ts.seller_id = u.id
WHERE u.role = 'seller';

-- ============ 存储过程：过期未支付订单自动取消 ============
-- 只释放属于该订单的座位（schedule_seat.order_id 指向该订单的行）；
-- 仅持锁未下单的座位（order_id 为 NULL）不受影响。
DELIMITER //
DROP PROCEDURE IF EXISTS sp_expire_pending_orders //
CREATE PROCEDURE sp_expire_pending_orders()
BEGIN
  UPDATE schedule_seat
     SET status = 'available', locked_until = NULL, locked_by = NULL, order_id = NULL
   WHERE order_id IN (
     SELECT id FROM ticket_order
      WHERE status = 'pending' AND expire_at IS NOT NULL AND expire_at < NOW()
   );
  UPDATE ticket
     SET status = 'cancelled'
   WHERE order_id IN (
     SELECT id FROM ticket_order
      WHERE status = 'pending' AND expire_at IS NOT NULL AND expire_at < NOW()
   );
  UPDATE ticket_order
     SET status = 'cancelled'
   WHERE status = 'pending' AND expire_at IS NOT NULL AND expire_at < NOW();
END //
DELIMITER ;

-- 可选：事件调度器（默认不开启）。
-- 如需每分钟自动清理过期待支付订单，先开启调度器再建事件：
--   SET GLOBAL event_scheduler = ON;
--   CREATE EVENT IF NOT EXISTS ev_expire_pending_orders
--     ON SCHEDULE EVERY 1 MINUTE
--     DO CALL sp_expire_pending_orders();
