package com.ferry.entity;

import java.time.LocalDateTime;

/** sys_user：密码存 password_hash + salt，hash = SHA-256(salt + ":" + 明文)。 */
public class SysUser {
    public Long id;
    public String username;
    public String passwordHash;
    public String salt;
    public String name;
    public String phone;
    public String idCard;
    public String role;   // admin / seller / passenger
    public String status; // active / disabled
    public Integer failCount;
    public LocalDateTime lockedUntil;
    public LocalDateTime createdAt;
    public LocalDateTime updatedAt;
}
