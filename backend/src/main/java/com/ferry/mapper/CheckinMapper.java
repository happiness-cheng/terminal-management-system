package com.ferry.mapper;

import com.ferry.entity.CheckinRecord;
import org.apache.ibatis.annotations.Insert;
import org.apache.ibatis.annotations.Mapper;
import org.apache.ibatis.annotations.Options;
import org.apache.ibatis.annotations.Select;

import java.util.List;
import java.util.Map;

@Mapper
public interface CheckinMapper {
    @Insert("INSERT INTO checkin_record(ticket_id, checker_id, checked_at) "
            + "VALUES(#{ticketId}, #{checkerId}, #{checkedAt})")
    @Options(useGeneratedKeys = true, keyProperty = "id")
    int insert(CheckinRecord record);

    @Select("SELECT * FROM checkin_record ORDER BY checked_at DESC")
    List<CheckinRecord> findAll();

    /** 带所属订单 id，供 getState 按乘客可见订单过滤。 */
    @Select("SELECT c.id AS id, c.ticket_id AS ticketId, c.checker_id AS checkerId, "
            + "c.checked_at AS checkedAt, t.order_id AS orderId "
            + "FROM checkin_record c JOIN ticket t ON t.id = c.ticket_id ORDER BY c.checked_at DESC")
    List<Map<String, Object>> findAllWithOrder();
}
