package com.ferry.common;

import java.time.Instant;
import java.time.LocalDateTime;
import java.time.ZoneId;
import java.time.format.DateTimeFormatter;

/** 时间：库里 DATETIME，返回前端一律转 epoch 毫秒。
 *  时区默认跟随 JVM/系统时区（可用 -Dferry.timezone 或环境变量 FERRY_TZ 覆盖），
 *  避免硬编码 Asia/Shanghai 在非 UTC+8 机器上造成班次时间偏移。 */
public final class TimeUtil {
    public static final ZoneId ZONE = resolveZone();
    public static final DateTimeFormatter ORDER_NO_FMT = DateTimeFormatter.ofPattern("yyyyMMddHHmmss");

    private TimeUtil() {
    }

    private static ZoneId resolveZone() {
        String tz = System.getProperty("ferry.timezone");
        if (tz == null || tz.isBlank()) {
            tz = System.getenv("FERRY_TZ");
        }
        if (tz != null && !tz.isBlank()) {
            try {
                return ZoneId.of(tz);
            } catch (Exception ignored) {
                // 配置非法则回退系统时区
            }
        }
        return ZoneId.systemDefault();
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
