package com.ferry.mapper;

import com.ferry.entity.ScheduleSeat;
import com.ferry.entity.ShipSeat;
import org.apache.ibatis.annotations.Delete;
import org.apache.ibatis.annotations.Insert;
import org.apache.ibatis.annotations.Mapper;
import org.apache.ibatis.annotations.Param;
import org.apache.ibatis.annotations.Select;
import org.apache.ibatis.annotations.Update;

import java.time.LocalDateTime;
import java.util.List;

@Mapper
public interface ScheduleSeatMapper {
    @Select("SELECT * FROM schedule_seat WHERE schedule_id = #{scheduleId} ORDER BY id")
    List<ScheduleSeat> findByScheduleId(Long scheduleId);

    @Select("SELECT * FROM schedule_seat WHERE schedule_id = #{scheduleId} AND seat_label = #{label}")
    ScheduleSeat findByScheduleAndLabel(@Param("scheduleId") Long scheduleId, @Param("label") String label);

    @Select("SELECT COUNT(*) FROM schedule_seat WHERE schedule_id = #{scheduleId}")
    int countBySchedule(Long scheduleId);

    /** 行级锁：锁定指定班次的若干座位行（SELECT ... FOR UPDATE，须在事务内调用）。 */
    @Select({"<script>",
            "SELECT * FROM schedule_seat WHERE schedule_id = #{scheduleId} AND seat_label IN",
            "<foreach item='label' collection='labels' open='(' separator=',' close=')'>#{label}</foreach>",
            "FOR UPDATE",
            "</script>"})
    List<ScheduleSeat> lockByScheduleAndLabels(@Param("scheduleId") Long scheduleId,
                                               @Param("labels") List<String> labels);

    /** 按船舶全部 ship_seat 批量初始化班次座位。 */
    @Insert({"<script>",
            "INSERT INTO schedule_seat(schedule_id, ship_seat_id, seat_label, status) VALUES",
            "<foreach item='seat' collection='seats' separator=','>",
            "(#{scheduleId}, #{seat.id}, #{seat.seatLabel}, 'available')",
            "</foreach>",
            "</script>"})
    int insertBatch(@Param("scheduleId") Long scheduleId, @Param("seats") List<ShipSeat> seats);

    @Insert("INSERT INTO schedule_seat(schedule_id, ship_seat_id, seat_label, status) "
            + "VALUES(#{scheduleId}, #{shipSeatId}, #{seatLabel}, 'available')")
    int insert(ScheduleSeat seat);

    @Update("UPDATE schedule_seat SET status = #{status}, locked_until = #{lockedUntil}, "
            + "locked_by = #{lockedBy}, order_id = #{orderId} WHERE id = #{id}")
    int updateSeat(ScheduleSeat seat);

    /** 释放某订单占用的全部座位（退票/取消/改签/超时）。 */
    @Update("UPDATE schedule_seat SET status = 'available', locked_until = NULL, locked_by = NULL, order_id = NULL "
            + "WHERE order_id = #{orderId}")
    int releaseByOrder(Long orderId);

    /** 释放已过期的无订单座位锁定（hold 锁 5 分钟超时）。 */
    @Update("UPDATE schedule_seat SET status = 'available', locked_until = NULL, locked_by = NULL, order_id = NULL "
            + "WHERE status = 'locked' AND locked_until < #{now} AND order_id IS NULL")
    int releaseExpiredOrphanLocks(@Param("now") LocalDateTime now);

    /** 取消班次时释放该班次全部无订单锁定。 */
    @Update("UPDATE schedule_seat SET status = 'available', locked_until = NULL, locked_by = NULL, order_id = NULL "
            + "WHERE schedule_id = #{scheduleId} AND status = 'locked' AND order_id IS NULL")
    int releaseOrphanLocksBySchedule(Long scheduleId);

    @Update("UPDATE schedule_seat SET status = 'sold', locked_until = NULL, locked_by = NULL WHERE order_id = #{orderId}")
    int markSoldByOrder(Long orderId);

    @Update("UPDATE schedule_seat SET status = 'checked' WHERE schedule_id = #{scheduleId} AND seat_label = #{label}")
    int markChecked(@Param("scheduleId") Long scheduleId, @Param("label") String label);

    @Delete("DELETE FROM schedule_seat WHERE schedule_id = #{scheduleId}")
    int deleteBySchedule(Long scheduleId);
}
