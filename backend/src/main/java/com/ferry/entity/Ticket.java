package com.ferry.entity;

import java.time.LocalDateTime;

/** ticket：status 为 locked / sold / checked / refunded / cancelled。 */
public class Ticket {
    public Long id;
    public String ticketNo;
    public Long orderId;
    public Long scheduleId;
    public Long scheduleSeatId;
    public String seatLabel;
    public String passengerName;
    public String idCard;
    public String phone;
    public Integer priceCents;
    public String status;
    public LocalDateTime checkedAt;
    public Long checkerId;
}
