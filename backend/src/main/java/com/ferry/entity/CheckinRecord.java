package com.ferry.entity;

import java.time.LocalDateTime;

/** checkin_record。 */
public class CheckinRecord {
    public Long id;
    public Long ticketId;
    public Long checkerId;
    public LocalDateTime checkedAt;
}
