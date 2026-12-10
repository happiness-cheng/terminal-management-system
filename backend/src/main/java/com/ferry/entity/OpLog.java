package com.ferry.entity;

import java.time.LocalDateTime;

/** op_log：type 为 refund / change / cancel。 */
public class OpLog {
    public Long id;
    public String type;
    public Long orderId;
    public Integer amountCents;
    public String reason;
    public Long operatorId;
    public LocalDateTime createdAt;
}
