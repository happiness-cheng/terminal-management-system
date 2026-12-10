package com.ferry.common;

/** 手机号 / 身份证格式校验（与旧版 JS store 一致）。 */
public final class ValidationUtil {
    private ValidationUtil() {
    }

    public static boolean phoneOk(String s) {
        return s != null && s.matches("^1\\d{10}$");
    }

    public static boolean idOk(String s) {
        return s != null && s.matches("^\\d{17}[\\dXx]$");
    }

    public static void requirePhone(String s) {
        if (!phoneOk(s)) {
            throw new BusinessException("手机号须为 11 位数字");
        }
    }

    public static void requireIdCard(String s) {
        if (!idOk(s)) {
            throw new BusinessException("身份证号须为 18 位");
        }
    }
}
