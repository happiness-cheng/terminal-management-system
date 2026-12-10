package com.ferry.mapper;

import org.apache.ibatis.annotations.Mapper;
import org.apache.ibatis.annotations.Param;
import org.apache.ibatis.annotations.Select;

import java.time.LocalDateTime;
import java.util.List;
import java.util.Map;

/**
 * 统计：全部用 SQL 聚合（COUNT / SUM / AVG / GROUP BY / ORDER BY / CASE WHEN / HAVING / JOIN）。
 */
@Mapper
public interface StatsMapper {

    /** 当日订单数 / 已支付收入 / 已支付订单数。 */
    @Select("SELECT COUNT(*) AS orderCount, "
            + "COALESCE(SUM(CASE WHEN status IN ('paid', 'checked') THEN total_cents ELSE 0 END), 0) AS revenueCents, "
            + "COALESCE(SUM(CASE WHEN status IN ('paid', 'checked') THEN 1 ELSE 0 END), 0) AS paidCount "
            + "FROM ticket_order WHERE created_at >= #{dayStart} AND created_at < #{dayEnd}")
    Map<String, Object> todayOverview(@Param("dayStart") LocalDateTime dayStart,
                                      @Param("dayEnd") LocalDateTime dayEnd);

    @Select("SELECT COUNT(*) FROM schedule WHERE is_deleted = 0 AND status = 'selling' AND depart_at > #{now}")
    int sellingCount(@Param("now") LocalDateTime now);

    @Select("SELECT COUNT(*) FROM sys_user")
    int userCount();

    /** 按日售票：订单数 + 已支付收入。 */
    @Select({"<script>",
            "SELECT DATE_FORMAT(created_at, '%Y-%m-%d') AS day, COUNT(*) AS orderCount,",
            "  COALESCE(SUM(CASE WHEN status IN ('paid', 'checked') THEN total_cents ELSE 0 END), 0) AS revenueCents",
            "FROM ticket_order WHERE 1 = 1",
            "<if test=\"from != null\"> AND created_at &gt;= #{from}</if>",
            "<if test=\"to != null\"> AND created_at &lt; #{to}</if>",
            "GROUP BY DATE_FORMAT(created_at, '%Y-%m-%d') ORDER BY day",
            "</script>"})
    List<Map<String, Object>> salesDaily(@Param("from") LocalDateTime from, @Param("to") LocalDateTime to);

    /** 每班次上座率：座位总数 / 已售+已检数 / 占比。 */
    @Select("SELECT sc.id AS scheduleId, r.name AS routeName, sc.depart_at AS departAt, "
            + "COUNT(ss.id) AS seatCount, "
            + "COALESCE(SUM(CASE WHEN ss.status IN ('sold', 'checked') THEN 1 ELSE 0 END), 0) AS soldCount, "
            + "COALESCE(AVG(CASE WHEN ss.status IN ('sold', 'checked') THEN 1 ELSE 0 END), 0) AS occupancyRate "
            + "FROM schedule sc LEFT JOIN schedule_seat ss ON ss.schedule_id = sc.id "
            + "LEFT JOIN route r ON r.id = sc.route_id "
            + "WHERE sc.is_deleted = 0 GROUP BY sc.id, r.name, sc.depart_at ORDER BY sc.depart_at")
    List<Map<String, Object>> occupancy();

    /** 按日收入：仅已支付/已检票订单，按 paid_at 分组。 */
    @Select({"<script>",
            "SELECT DATE_FORMAT(paid_at, '%Y-%m-%d') AS day,",
            "  COALESCE(SUM(total_cents), 0) AS revenueCents, COUNT(*) AS orderCount",
            "FROM ticket_order WHERE status IN ('paid', 'checked') AND paid_at IS NOT NULL",
            "<if test=\"from != null\"> AND paid_at &gt;= #{from}</if>",
            "<if test=\"to != null\"> AND paid_at &lt; #{to}</if>",
            "GROUP BY DATE_FORMAT(paid_at, '%Y-%m-%d') ORDER BY day",
            "</script>"})
    List<Map<String, Object>> incomeDaily(@Param("from") LocalDateTime from, @Param("to") LocalDateTime to);

    /** 售票员业绩：按 seller_id 分组；售票员只传自己 id 时只返回自己。 */
    @Select({"<script>",
            "SELECT o.seller_id AS sellerId, u.name AS sellerName, COUNT(*) AS orderCount,",
            "  COALESCE(SUM(o.total_cents), 0) AS revenueCents",
            "FROM ticket_order o LEFT JOIN sys_user u ON u.id = o.seller_id",
            "WHERE o.status IN ('paid', 'checked') AND o.seller_id IS NOT NULL",
            "<if test=\"sellerId != null\"> AND o.seller_id = #{sellerId}</if>",
            "GROUP BY o.seller_id, u.name HAVING COUNT(*) &gt; 0 ORDER BY revenueCents DESC",
            "</script>"})
    List<Map<String, Object>> sellerStats(@Param("sellerId") Long sellerId);
}
