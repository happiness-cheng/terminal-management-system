package com.ferry.entity;

import java.time.LocalDateTime;

/** route：唯一键 (from_port, to_port, name)。 */
public class Route {
    public Long id;
    public String name;
    public String fromPort;
    public String toPort;
    public Integer durationMin;
    public String description;
    public Integer isDeleted;
    public LocalDateTime createdAt;
    public LocalDateTime updatedAt;
}
