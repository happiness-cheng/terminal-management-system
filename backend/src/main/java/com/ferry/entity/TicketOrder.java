package com.ferry.entity;

import java.time.LocalDateTime;

/** ticket_order：status 为 pending / paid / cancelled / refunded / checked / changed。 */
public class TicketOrder {
    public Long id;
    public String orderNo;
    public Long userId;
    public Long sellerId;
    public Long scheduleId;
    public Integer totalCents;
    public String status;
    public LocalDateTime createdAt;
    public LocalDateTime paidAt;
    public LocalDateTime expireAt;
}
