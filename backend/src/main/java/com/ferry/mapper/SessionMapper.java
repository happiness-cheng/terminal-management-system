package com.ferry.mapper;

import com.ferry.entity.UserSession;
import org.apache.ibatis.annotations.Delete;
import org.apache.ibatis.annotations.Insert;
import org.apache.ibatis.annotations.Mapper;
import org.apache.ibatis.annotations.Select;

@Mapper
public interface SessionMapper {
    @Select("SELECT * FROM user_session WHERE token = #{token}")
    UserSession findByToken(String token);

    @Insert("INSERT INTO user_session(token, user_id, created_at, expires_at) "
            + "VALUES(#{token}, #{userId}, #{createdAt}, #{expiresAt})")
    int insert(UserSession session);

    @Delete("DELETE FROM user_session WHERE token = #{token}")
    int deleteByToken(String token);

    @Delete("DELETE FROM user_session WHERE expires_at < NOW()")
    int deleteExpired();
}
