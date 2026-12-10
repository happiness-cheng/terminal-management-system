package com.ferry.entity;

import java.time.LocalDateTime;

/** schedule_seat：UNIQUE(schedule_id, seat_label)，status 为 available / locked / sold / checked。 */
public class ScheduleSeat {
    public Long id;
    public Long scheduleId;
    public Long shipSeatId;
    public String seatLabel;
    public String status;
    public LocalDateTime lockedUntil;
    public Long lockedBy;
    public Long orderId;
}
