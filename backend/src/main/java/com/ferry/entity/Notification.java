package com.ferry.entity;

import java.time.LocalDateTime;

/** notification。 */
public class Notification {
    public Long id;
    public Long userId;
    public Long orderId;
    public Long scheduleId;
    public String type;
    public String content;
    public Integer isRead;
    public LocalDateTime createdAt;
}
