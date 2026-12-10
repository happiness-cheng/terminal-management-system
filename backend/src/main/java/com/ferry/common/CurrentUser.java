package com.ferry.common;

import com.ferry.entity.SysUser;

/** 当前登录用户（拦截器写入 ThreadLocal，请求结束时清理）。 */
public final class CurrentUser {
    private static final ThreadLocal<SysUser> HOLDER = new ThreadLocal<>();

    private CurrentUser() {
    }

    public static void set(SysUser user) {
        HOLDER.set(user);
    }

    public static void clear() {
        HOLDER.remove();
    }

    /** 未登录时抛 401。 */
    public static SysUser require() {
        SysUser user = HOLDER.get();
        if (user == null) {
            throw new UnauthorizedException();
        }
        return user;
    }

    public static void requireRole(String... roles) {
        SysUser me = require();
        for (String role : roles) {
            if (role.equals(me.role)) {
                return;
            }
        }
        throw new BusinessException("无权限执行此操作");
    }

    public static boolean isPassenger(SysUser user) {
        return "passenger".equals(user.role);
    }
}
