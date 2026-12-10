package com.ferry.entity;

import java.time.LocalDateTime;

/** ship：type 为 普通船 / 高速船 / 豪华船。 */
public class Ship {
    public Long id;
    public String name;
    public Integer seatCount;
    public String type;
    public String description;
    public Integer isDeleted;
    public LocalDateTime createdAt;
    public LocalDateTime updatedAt;
}
