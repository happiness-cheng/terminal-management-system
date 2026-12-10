package com.ferry.mapper;

import com.ferry.entity.Ship;
import org.apache.ibatis.annotations.Insert;
import org.apache.ibatis.annotations.Mapper;
import org.apache.ibatis.annotations.Options;
import org.apache.ibatis.annotations.Select;
import org.apache.ibatis.annotations.Update;

import java.util.List;

@Mapper
public interface ShipMapper {
    @Select("SELECT * FROM ship WHERE id = #{id}")
    Ship findById(Long id);

    @Select("SELECT * FROM ship WHERE is_deleted = 0 ORDER BY id")
    List<Ship> findAllActive();

    @Insert("INSERT INTO ship(name, seat_count, type, description, is_deleted, created_at, updated_at) "
            + "VALUES(#{name}, #{seatCount}, #{type}, #{description}, 0, NOW(), NOW())")
    @Options(useGeneratedKeys = true, keyProperty = "id")
    int insert(Ship ship);

    @Update("UPDATE ship SET name = #{name}, seat_count = #{seatCount}, type = #{type}, "
            + "description = #{description}, updated_at = NOW() WHERE id = #{id}")
    int update(Ship ship);

    @Update("UPDATE ship SET is_deleted = 1, updated_at = NOW() WHERE id = #{id}")
    int softDelete(Long id);
}
