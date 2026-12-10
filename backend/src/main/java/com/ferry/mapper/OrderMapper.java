package com.ferry.mapper;

import com.ferry.entity.TicketOrder;
import org.apache.ibatis.annotations.Insert;
import org.apache.ibatis.annotations.Mapper;
import org.apache.ibatis.annotations.Options;
import org.apache.ibatis.annotations.Param;
import org.apache.ibatis.annotations.Select;
import org.apache.ibatis.annotations.Update;

import java.time.LocalDateTime;
import java.util.List;
import java.util.Map;

@Mapper
public interface OrderMapper {
    @Select("SELECT * FROM ticket_order WHERE id = #{id}")
    TicketOrder findById(Long id);

    @Select("SELECT * FROM ticket_order WHERE schedule_id = #{scheduleId} ORDER BY created_at DESC")
    List<TicketOrder> findByScheduleId(Long scheduleId);

    /** 班次取消时需处理的已支付订单（含整单已检票 checked，否则会漏退）。 */
    @Select("SELECT * FROM ticket_order WHERE schedule_id = #{scheduleId} AND status IN ('paid', 'checked')")
    List<TicketOrder> findPaidBySchedule(Long scheduleId);

    /** 班次取消时需处理的待支付订单。 */
    @Select("SELECT * FROM ticket_order WHERE schedule_id = #{scheduleId} AND status = 'pending'")
    List<TicketOrder> findPendingBySchedule(Long scheduleId);

    /** 该班次上未终结的订单数（编辑班次发船时间/票价/船舶时校验用）。 */
    @Select("SELECT COUNT(*) FROM ticket_order WHERE schedule_id = #{scheduleId} "
            + "AND status NOT IN ('cancelled', 'refunded', 'changed')")
    int countActiveBySchedule(Long scheduleId);

    /** 未完成订单（删除班次时校验用）。 */
    @Select("SELECT COUNT(*) FROM ticket_order WHERE schedule_id = #{scheduleId} "
            + "AND status IN ('pending', 'paid', 'checked')")
    int countUnfinishedBySchedule(Long scheduleId);

    @Select("SELECT * FROM ticket_order WHERE status = 'pending' AND expire_at IS NOT NULL AND expire_at < #{now}")
    List<TicketOrder> findPendingExpired(@Param("now") LocalDateTime now);

    /** getState 用：全部订单（created_at 倒序），再由 Service 按角色过滤。 */
    @Select("SELECT * FROM ticket_order ORDER BY created_at DESC")
    List<TicketOrder> findAllForState();

    @Insert("INSERT INTO ticket_order(order_no, user_id, seller_id, schedule_id, total_cents, status, created_at, paid_at, expire_at) "
            + "VALUES(#{orderNo}, #{userId}, #{sellerId}, #{scheduleId}, #{totalCents}, #{status}, #{createdAt}, #{paidAt}, #{expireAt})")
    @Options(useGeneratedKeys = true, keyProperty = "id")
    int insert(TicketOrder order);

    @Update("UPDATE ticket_order SET status = #{status} WHERE id = #{id}")
    int updateStatus(@Param("id") Long id, @Param("status") String status);

    @Update("UPDATE ticket_order SET status = 'paid', paid_at = #{paidAt}, expire_at = NULL WHERE id = #{id}")
    int markPaid(@Param("id") Long id, @Param("paidAt") LocalDateTime paidAt);

    @Select({"<script>",
            "SELECT o.id AS id, o.order_no AS orderNo, o.user_id AS userId, o.seller_id AS sellerId,",
            "  o.schedule_id AS scheduleId, o.total_cents AS totalCents, o.status AS status,",
            "  o.created_at AS createdAt, o.paid_at AS paidAt, o.expire_at AS expireAt,",
            "  u.name AS userName, r.name AS routeName, sc.depart_at AS departAt",
            "FROM ticket_order o LEFT JOIN sys_user u ON u.id = o.user_id",
            "  JOIN schedule sc ON sc.id = o.schedule_id JOIN route r ON r.id = sc.route_id",
            "WHERE 1 = 1",
            "<if test=\"status != null and status != ''\"> AND o.status = #{status}</if>",
            "<if test=\"keyword != null and keyword != ''\">",
            "  AND (o.order_no LIKE CONCAT('%', #{keyword}, '%') OR u.name LIKE CONCAT('%', #{keyword}, '%')",
            "       OR EXISTS (SELECT 1 FROM ticket tk WHERE tk.order_id = o.id AND tk.passenger_name LIKE CONCAT('%', #{keyword}, '%')))",
            "</if>",
            "<if test=\"dayStart != null\"> AND o.created_at &gt;= #{dayStart}</if>",
            "<if test=\"dayEnd != null\"> AND o.created_at &lt; #{dayEnd}</if>",
            "<if test=\"scopeUserId != null\"> AND o.user_id = #{scopeUserId}</if>",
            "<if test=\"scopeSellerId != null\"> AND (o.seller_id = #{scopeSellerId} OR o.user_id = #{scopeSellerId})</if>",
            "ORDER BY o.created_at DESC LIMIT #{offset}, #{size}",
            "</script>"})
    List<Map<String, Object>> listPage(@Param("status") String status, @Param("keyword") String keyword,
                                       @Param("dayStart") LocalDateTime dayStart, @Param("dayEnd") LocalDateTime dayEnd,
                                       @Param("scopeUserId") Long scopeUserId, @Param("scopeSellerId") Long scopeSellerId,
                                       @Param("offset") int offset, @Param("size") int size);

    @Select({"<script>",
            "SELECT COUNT(*) FROM ticket_order o LEFT JOIN sys_user u ON u.id = o.user_id WHERE 1 = 1",
            "<if test=\"status != null and status != ''\"> AND o.status = #{status}</if>",
            "<if test=\"keyword != null and keyword != ''\">",
            "  AND (o.order_no LIKE CONCAT('%', #{keyword}, '%') OR u.name LIKE CONCAT('%', #{keyword}, '%')",
            "       OR EXISTS (SELECT 1 FROM ticket tk WHERE tk.order_id = o.id AND tk.passenger_name LIKE CONCAT('%', #{keyword}, '%')))",
            "</if>",
            "<if test=\"dayStart != null\"> AND o.created_at &gt;= #{dayStart}</if>",
            "<if test=\"dayEnd != null\"> AND o.created_at &lt; #{dayEnd}</if>",
            "<if test=\"scopeUserId != null\"> AND o.user_id = #{scopeUserId}</if>",
            "<if test=\"scopeSellerId != null\"> AND (o.seller_id = #{scopeSellerId} OR o.user_id = #{scopeSellerId})</if>",
            "</script>"})
    int countPage(@Param("status") String status, @Param("keyword") String keyword,
                  @Param("dayStart") LocalDateTime dayStart, @Param("dayEnd") LocalDateTime dayEnd,
                  @Param("scopeUserId") Long scopeUserId, @Param("scopeSellerId") Long scopeSellerId);
}
