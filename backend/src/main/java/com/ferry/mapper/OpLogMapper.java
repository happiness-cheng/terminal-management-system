package com.ferry.mapper;

import com.ferry.entity.OpLog;
import org.apache.ibatis.annotations.Insert;
import org.apache.ibatis.annotations.Mapper;
import org.apache.ibatis.annotations.Options;
import org.apache.ibatis.annotations.Select;

import java.util.List;

@Mapper
public interface OpLogMapper {
    @Insert("INSERT INTO op_log(type, order_id, amount_cents, reason, operator_id, created_at) "
            + "VALUES(#{type}, #{orderId}, #{amountCents}, #{reason}, #{operatorId}, #{createdAt})")
    @Options(useGeneratedKeys = true, keyProperty = "id")
    int insert(OpLog log);

    @Select("SELECT * FROM op_log ORDER BY created_at DESC")
    List<OpLog> findAll();
}
