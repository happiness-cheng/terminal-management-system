package com.ferry.entity;

/** ship_seat：UNIQUE(ship_id, seat_label)，座位号 A1..A10, B1.. 每行 10 座。 */
public class ShipSeat {
    public Long id;
    public Long shipId;
    public String seatLabel;
    public String rowLabel;
    public Integer seatNo;
}
