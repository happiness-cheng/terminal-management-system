package com.ferry.common;

import java.util.Map;

/**
 * 仅内部使用：成功直接返回业务对象，不包 ok 字段（除个别接口按任务书返回 {ok:true}，
 * 那些接口直接返回 Map.of("ok", true)）。此类供内部拼装固定形状时复用。
 */
public final class ApiResult {
    private ApiResult() {
    }

    public static Map<String, Object> ok() {
        return Map.of("ok", true);
    }

    public static Map<String, Object> of(String key, Object value) {
        return Map.of(key, value);
    }
}
