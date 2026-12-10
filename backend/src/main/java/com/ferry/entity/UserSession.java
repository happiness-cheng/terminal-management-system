package com.ferry.entity;

import java.time.LocalDateTime;

/** user_session：token 为主键，有效期 7 天。 */
public class UserSession {
    public String token;
    public Long userId;
    public LocalDateTime createdAt;
    public LocalDateTime expiresAt;
}
