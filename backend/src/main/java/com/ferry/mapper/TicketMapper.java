package com.ferry.mapper;

import com.ferry.entity.Ticket;
import org.apache.ibatis.annotations.Insert;
import org.apache.ibatis.annotations.Mapper;
import org.apache.ibatis.annotations.Options;
import org.apache.ibatis.annotations.Param;
import org.apache.ibatis.annotations.Select;
import org.apache.ibatis.annotations.Update;

import java.time.LocalDateTime;
import java.util.List;

@Mapper
public interface TicketMapper {
    @Select("SELECT * FROM ticket WHERE id = #{id}")
    Ticket findById(Long id);

    @Select("SELECT * FROM ticket WHERE order_id = #{orderId} ORDER BY id")
    List<Ticket> findByOrderId(Long orderId);

    @Select("SELECT * FROM ticket WHERE ticket_no = #{ticketNo}")
    List<Ticket> findByTicketNo(String ticketNo);

    @Select("SELECT t.* FROM ticket t JOIN ticket_order o ON o.id = t.order_id WHERE o.order_no = #{orderNo}")
    List<Ticket> findByOrderNo(String orderNo);

    @Select("SELECT * FROM ticket WHERE schedule_id = #{scheduleId} AND status IN ('sold', 'checked', 'locked')")
    List<Ticket> findActiveBySchedule(Long scheduleId);

    @Select("SELECT * FROM ticket WHERE schedule_id = #{scheduleId} AND id_card = #{idCard} "
            + "AND status IN ('sold', 'checked', 'locked')")
    List<Ticket> findActiveByScheduleAndIdCard(@Param("scheduleId") Long scheduleId,
                                               @Param("idCard") String idCard);

    @Select("SELECT COUNT(*) FROM ticket WHERE order_id = #{orderId} AND status = 'checked'")
    int countCheckedByOrder(Long orderId);

    @Select("SELECT COUNT(*) FROM ticket WHERE order_id = #{orderId}")
    int countByOrder(Long orderId);

    @Select("SELECT * FROM ticket ORDER BY id")
    List<Ticket> findAll();

    @Insert("INSERT INTO ticket(ticket_no, order_id, schedule_id, schedule_seat_id, seat_label, passenger_name, "
            + "id_card, phone, price_cents, status, checked_at, checker_id) "
            + "VALUES(#{ticketNo}, #{orderId}, #{scheduleId}, #{scheduleSeatId}, #{seatLabel}, #{passengerName}, "
            + "#{idCard}, #{phone}, #{priceCents}, #{status}, #{checkedAt}, #{checkerId})")
    @Options(useGeneratedKeys = true, keyProperty = "id")
    int insert(Ticket ticket);

    @Update("UPDATE ticket SET status = #{status} WHERE order_id = #{orderId}")
    int updateStatusByOrder(@Param("orderId") Long orderId, @Param("status") String status);

    @Update("UPDATE ticket SET status = #{toStatus} WHERE order_id = #{orderId} AND status = #{fromStatus}")
    int updateStatusByOrderAndStatus(@Param("orderId") Long orderId, @Param("fromStatus") String fromStatus,
                                     @Param("toStatus") String toStatus);

    @Update("UPDATE ticket SET status = 'checked', checked_at = #{checkedAt}, checker_id = #{checkerId} WHERE id = #{id}")
    int markChecked(@Param("id") Long id, @Param("checkedAt") LocalDateTime checkedAt,
                    @Param("checkerId") Long checkerId);

    /** 原子检票：仅当仍为 sold 才置 checked。返回 0 表示已被他人检过（并发保护）。 */
    @Update("UPDATE ticket SET status = 'checked', checked_at = #{checkedAt}, checker_id = #{checkerId} "
            + "WHERE id = #{id} AND status = 'sold'")
    int markCheckedIfSold(@Param("id") Long id, @Param("checkedAt") LocalDateTime checkedAt,
                          @Param("checkerId") Long checkerId);
}
