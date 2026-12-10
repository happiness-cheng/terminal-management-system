package com.ferry.mapper;

import com.ferry.entity.ShipSeat;
import org.apache.ibatis.annotations.Delete;
import org.apache.ibatis.annotations.Insert;
import org.apache.ibatis.annotations.Mapper;
import org.apache.ibatis.annotations.Options;
import org.apache.ibatis.annotations.Select;

import java.util.List;

@Mapper
public interface ShipSeatMapper {
    @Select("SELECT * FROM ship_seat WHERE ship_id = #{shipId} ORDER BY id")
    List<ShipSeat> findByShipId(Long shipId);

    @Select("SELECT seat_label FROM ship_seat WHERE ship_id = #{shipId} ORDER BY id")
    List<String> findLabelsByShipId(Long shipId);

    @Select("SELECT COUNT(*) FROM ship_seat WHERE ship_id = #{shipId}")
    int countByShipId(Long shipId);

    @Insert("INSERT INTO ship_seat(ship_id, seat_label, row_label, seat_no) "
            + "VALUES(#{shipId}, #{seatLabel}, #{rowLabel}, #{seatNo})")
    @Options(useGeneratedKeys = true, keyProperty = "id")
    int insert(ShipSeat seat);

    @Delete("DELETE FROM ship_seat WHERE ship_id = #{shipId}")
    int deleteByShipId(Long shipId);
}
