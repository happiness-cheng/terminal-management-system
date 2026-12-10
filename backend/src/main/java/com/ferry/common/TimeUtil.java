package com.ferry.common;

import java.time.Instant;
import java.time.LocalDateTime;
import java.time.ZoneId;
import java.time.format.DateTimeFormatter;

/** 时间：库里 DATETIME，返回前端一律转 epoch 毫秒（Asia/Shanghai）。 */
public final class TimeUtil {
    public static final ZoneId ZONE = ZoneId.of("Asia/Shanghai");
    public static final DateTimeFormatter ORDER_NO_FMT = DateTimeFormatter.ofPattern("yyyyMMddHHmmss");

    private TimeUtil() {
    }

    public static LocalDateTime now() {
        return LocalDateTime.now(ZONE);
    }

    /** LocalDateTime -> epoch 毫秒，null -> null。 */
    public static Long toEpoch(LocalDateTime t) {
        return t == null ? null : t.atZone(ZONE).toInstant().toEpochMilli();
    }

    /** epoch 毫秒 -> LocalDateTime。 */
    public static LocalDateTime fromEpoch(long epochMillis) {
        return LocalDateTime.ofInstant(Instant.ofEpochMilli(epochMillis), ZONE);
    }

    public static LocalDateTime dayStart(LocalDateTime day) {
        return day.toLocalDate().atStartOfDay();
    }
}
