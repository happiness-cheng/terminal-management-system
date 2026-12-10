package com.ferry.mapper;

import com.ferry.entity.Schedule;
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
public interface ScheduleMapper {
    @Select("SELECT * FROM schedule WHERE id = #{id}")
    Schedule findById(Long id);

    @Select("SELECT * FROM schedule WHERE is_deleted = 0 ORDER BY depart_at")
    List<Schedule> findAllActive();

    /** 同一船舶、非取消、时间段重叠的班次（编辑时排除自身）。 */
    @Select("SELECT * FROM schedule WHERE ship_id = #{shipId} AND status <> 'cancelled' AND is_deleted = 0 "
            + "AND depart_at < #{arriveAt} AND arrive_at > #{departAt} "
            + "AND (#{excludeId} IS NULL OR id <> #{excludeId})")
    List<Schedule> findConflicting(@Param("shipId") Long shipId, @Param("departAt") LocalDateTime departAt,
                                   @Param("arriveAt") LocalDateTime arriveAt, @Param("excludeId") Long excludeId);

    @Select("SELECT COUNT(*) FROM schedule WHERE is_deleted = 0 AND status = 'selling' AND depart_at > #{time}")
    int countSellingFuture(@Param("time") LocalDateTime time);

    @Insert("INSERT INTO schedule(route_id, ship_id, depart_at, arrive_at, price_cents, status, is_deleted, created_at, updated_at) "
            + "VALUES(#{routeId}, #{shipId}, #{departAt}, #{arriveAt}, #{priceCents}, #{status}, 0, NOW(), NOW())")
    @Options(useGeneratedKeys = true, keyProperty = "id")
    int insert(Schedule schedule);

    @Update("UPDATE schedule SET route_id = #{routeId}, ship_id = #{shipId}, depart_at = #{departAt}, "
            + "arrive_at = #{arriveAt}, price_cents = #{priceCents}, status = #{status}, updated_at = NOW() WHERE id = #{id}")
    int update(Schedule schedule);

    @Update("UPDATE schedule SET status = #{status}, updated_at = NOW() WHERE id = #{id}")
    int updateStatus(@Param("id") Long id, @Param("status") String status);

    @Update("UPDATE schedule SET is_deleted = 1, updated_at = NOW() WHERE id = #{id}")
    int softDelete(Long id);

    /** 未完成班次：draft/selling/departed，且（未发船，或已发船未完成）。 */
    @Select("SELECT COUNT(*) FROM schedule WHERE route_id = #{routeId} AND is_deleted = 0 "
            + "AND status IN ('draft', 'selling', 'departed') AND (depart_at > #{now} OR status = 'departed')")
    int countUnfinishedByRoute(@Param("routeId") Long routeId, @Param("now") LocalDateTime now);

    @Select("SELECT COUNT(*) FROM schedule WHERE ship_id = #{shipId} AND is_deleted = 0 "
            + "AND status IN ('draft', 'selling', 'departed') AND (depart_at > #{now} OR status = 'departed')")
    int countUnfinishedByShip(@Param("shipId") Long shipId, @Param("now") LocalDateTime now);

    @Select("SELECT COUNT(*) FROM schedule WHERE ship_id = #{shipId} AND is_deleted = 0")
    int countByShip(Long shipId);

    /** 定时推进：selling 且已发船 -> departed。 */
    @Update("UPDATE schedule SET status = 'departed', updated_at = NOW() "
            + "WHERE is_deleted = 0 AND status = 'selling' AND depart_at <= #{now}")
    int advanceToDeparted(@Param("now") LocalDateTime now);

    /** 定时推进：departed 且已到站 -> completed。 */
    @Update("UPDATE schedule SET status = 'completed', updated_at = NOW() "
            + "WHERE is_deleted = 0 AND status = 'departed' AND arrive_at <= #{now}")
    int advanceToCompleted(@Param("now") LocalDateTime now);

    @Select({"<script>",
            "SELECT sc.id AS id, sc.route_id AS routeId, sc.ship_id AS shipId,",
            "  sc.depart_at AS departAt, sc.arrive_at AS arriveAt, sc.price_cents AS priceCents, sc.status AS status,",
            "  r.name AS routeName, r.from_port AS fromPort, r.to_port AS toPort, s.name AS shipName",
            "FROM schedule sc JOIN route r ON r.id = sc.route_id JOIN ship s ON s.id = sc.ship_id",
            "WHERE sc.is_deleted = 0",
            "<if test=\"routeId != null\"> AND sc.route_id = #{routeId}</if>",
            "<if test=\"shipId != null\"> AND sc.ship_id = #{shipId}</if>",
            "<if test=\"dayStart != null\"> AND sc.depart_at &gt;= #{dayStart}</if>",
            "<if test=\"dayEnd != null\"> AND sc.depart_at &lt; #{dayEnd}</if>",
            "ORDER BY sc.depart_at LIMIT #{offset}, #{size}",
            "</script>"})
    List<Map<String, Object>> listPage(@Param("routeId") Long routeId, @Param("shipId") Long shipId,
                                       @Param("dayStart") LocalDateTime dayStart, @Param("dayEnd") LocalDateTime dayEnd,
                                       @Param("offset") int offset, @Param("size") int size);

    @Select({"<script>",
            "SELECT COUNT(*) FROM schedule sc WHERE sc.is_deleted = 0",
            "<if test=\"routeId != null\"> AND sc.route_id = #{routeId}</if>",
            "<if test=\"shipId != null\"> AND sc.ship_id = #{shipId}</if>",
            "<if test=\"dayStart != null\"> AND sc.depart_at &gt;= #{dayStart}</if>",
            "<if test=\"dayEnd != null\"> AND sc.depart_at &lt; #{dayEnd}</if>",
            "</script>"})
    int countPage(@Param("routeId") Long routeId, @Param("shipId") Long shipId,
                  @Param("dayStart") LocalDateTime dayStart, @Param("dayEnd") LocalDateTime dayEnd);
}
