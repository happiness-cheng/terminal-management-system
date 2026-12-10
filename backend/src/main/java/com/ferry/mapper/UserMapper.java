package com.ferry.mapper;

import com.ferry.entity.SysUser;
import org.apache.ibatis.annotations.Insert;
import org.apache.ibatis.annotations.Mapper;
import org.apache.ibatis.annotations.Options;
import org.apache.ibatis.annotations.Param;
import org.apache.ibatis.annotations.Select;
import org.apache.ibatis.annotations.Update;

import java.time.LocalDateTime;
import java.util.List;

@Mapper
public interface UserMapper {
    @Select("SELECT * FROM sys_user WHERE id = #{id}")
    SysUser findById(Long id);

    @Select("SELECT * FROM sys_user WHERE username = #{username}")
    SysUser findByUsername(String username);

    @Select("SELECT * FROM sys_user ORDER BY id")
    List<SysUser> findAll();

    @Select("SELECT COUNT(*) FROM sys_user WHERE username = #{username} "
            + "AND (#{excludeId} IS NULL OR id <> #{excludeId})")
    int countByUsername(@Param("username") String username, @Param("excludeId") Long excludeId);

    @Insert("INSERT INTO sys_user(username, password_hash, salt, name, phone, id_card, role, status, "
            + "fail_count, locked_until, created_at, updated_at) "
            + "VALUES(#{username}, #{passwordHash}, #{salt}, #{name}, #{phone}, #{idCard}, #{role}, #{status}, "
            + "#{failCount}, #{lockedUntil}, NOW(), NOW())")
    @Options(useGeneratedKeys = true, keyProperty = "id")
    int insert(SysUser user);

    @Update("UPDATE sys_user SET username = #{username}, name = #{name}, phone = #{phone}, "
            + "id_card = #{idCard}, role = #{role}, updated_at = NOW() WHERE id = #{id}")
    int updateBasic(SysUser user);

    @Update("UPDATE sys_user SET password_hash = #{passwordHash}, salt = #{salt}, updated_at = NOW() WHERE id = #{id}")
    int updatePassword(@Param("id") Long id, @Param("passwordHash") String passwordHash,
                       @Param("salt") String salt);

    @Update("UPDATE sys_user SET name = #{name}, phone = #{phone}, updated_at = NOW() WHERE id = #{id}")
    int updateProfile(@Param("id") Long id, @Param("name") String name, @Param("phone") String phone);

    @Update("UPDATE sys_user SET status = #{status}, updated_at = NOW() WHERE id = #{id}")
    int updateStatus(@Param("id") Long id, @Param("status") String status);

    @Update("UPDATE sys_user SET fail_count = #{failCount}, locked_until = #{lockedUntil}, "
            + "updated_at = NOW() WHERE id = #{id}")
    int updateFail(@Param("id") Long id, @Param("failCount") int failCount,
                   @Param("lockedUntil") LocalDateTime lockedUntil);

    @Update("UPDATE sys_user SET fail_count = 0, locked_until = NULL, updated_at = NOW() WHERE id = #{id}")
    int clearFail(Long id);
}
