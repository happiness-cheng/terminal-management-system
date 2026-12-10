package com.ferry.mapper;

import com.ferry.entity.Route;
import org.apache.ibatis.annotations.Insert;
import org.apache.ibatis.annotations.Mapper;
import org.apache.ibatis.annotations.Options;
import org.apache.ibatis.annotations.Param;
import org.apache.ibatis.annotations.Select;
import org.apache.ibatis.annotations.Update;

import java.util.List;

@Mapper
public interface RouteMapper {
    @Select("SELECT * FROM route WHERE id = #{id}")
    Route findById(Long id);

    @Select("SELECT * FROM route WHERE is_deleted = 0 ORDER BY id")
    List<Route> findAllActive();

    @Select("SELECT * FROM route WHERE from_port = #{fromPort} AND to_port = #{toPort} AND name = #{name} "
            + "AND is_deleted = 0 AND (#{excludeId} IS NULL OR id <> #{excludeId})")
    Route findDuplicate(@Param("fromPort") String fromPort, @Param("toPort") String toPort,
                        @Param("name") String name, @Param("excludeId") Long excludeId);

    @Insert("INSERT INTO route(name, from_port, to_port, duration_min, description, is_deleted, created_at, updated_at) "
            + "VALUES(#{name}, #{fromPort}, #{toPort}, #{durationMin}, #{description}, 0, NOW(), NOW())")
    @Options(useGeneratedKeys = true, keyProperty = "id")
    int insert(Route route);

    @Update("UPDATE route SET name = #{name}, from_port = #{fromPort}, to_port = #{toPort}, "
            + "duration_min = #{durationMin}, description = #{description}, updated_at = NOW() WHERE id = #{id}")
    int update(Route route);

    @Update("UPDATE route SET is_deleted = 1, updated_at = NOW() WHERE id = #{id}")
    int softDelete(Long id);

    @Select({"<script>",
            "SELECT * FROM route WHERE is_deleted = 0",
            "<if test=\"keyword != null and keyword != ''\">",
            "  AND (name LIKE CONCAT('%', #{keyword}, '%')",
            "    OR from_port LIKE CONCAT('%', #{keyword}, '%')",
            "    OR to_port LIKE CONCAT('%', #{keyword}, '%'))",
            "</if>",
            "ORDER BY id LIMIT #{offset}, #{size}",
            "</script>"})
    List<Route> listPage(@Param("keyword") String keyword, @Param("offset") int offset,
                         @Param("size") int size);

    @Select({"<script>",
            "SELECT COUNT(*) FROM route WHERE is_deleted = 0",
            "<if test=\"keyword != null and keyword != ''\">",
            "  AND (name LIKE CONCAT('%', #{keyword}, '%')",
            "    OR from_port LIKE CONCAT('%', #{keyword}, '%')",
            "    OR to_port LIKE CONCAT('%', #{keyword}, '%'))",
            "</if>",
            "</script>"})
    int countPage(@Param("keyword") String keyword);

    @Select("SELECT * FROM route WHERE is_deleted = 0 ORDER BY id")
    List<Route> findAllOrdered();

    @Select("SELECT COUNT(*) FROM route WHERE is_deleted = 0")
    int countActive();
}
