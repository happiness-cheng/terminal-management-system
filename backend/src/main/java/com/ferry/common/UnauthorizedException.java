package com.ferry.common;

/** 未登录 / 会话过期：全局异常处理将其转为 401 {message:"登录状态已失效，请重新登录"}。 */
public class UnauthorizedException extends RuntimeException {
    public UnauthorizedException() {
        super("登录状态已失效，请重新登录");
    }

    public UnauthorizedException(String message) {
        super(message);
    }
}
