package com.ferry.common;

/** 业务错误：全局异常处理将其转为 400 {message}。 */
public class BusinessException extends RuntimeException {
    public BusinessException(String message) {
        super(message);
    }
}
