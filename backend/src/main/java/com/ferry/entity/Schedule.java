package com.ferry.entity;

import java.time.LocalDateTime;

/** schedule：status 为 draft / selling / departed / completed / cancelled。 */
public class Schedule {
    public Long id;
    public Long routeId;
    public Long shipId;
    public LocalDateTime departAt;
    public LocalDateTime arriveAt;
    public Integer priceCents;
    public String status;
    public Integer isDeleted;
    public LocalDateTime createdAt;
    public LocalDateTime updatedAt;
}
