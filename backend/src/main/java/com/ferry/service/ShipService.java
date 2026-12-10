package com.ferry.service;

import com.ferry.common.BusinessException;
import com.ferry.common.CurrentUser;
import com.ferry.common.TimeUtil;
import com.ferry.dto.Dtos.ShipRequest;
import com.ferry.entity.Ship;
import com.ferry.entity.ShipSeat;
import com.ferry.mapper.ScheduleMapper;
import com.ferry.mapper.ShipMapper;
import com.ferry.mapper.ShipSeatMapper;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.ArrayList;
import java.util.List;
import java.util.Map;

/** 船舶管理（admin）。新建时按座位数生成 ship_seat：A1..A10, B1.. 每行 10 座。 */
@Service
public class ShipService {
    private final ShipMapper shipMapper;
    private final ShipSeatMapper shipSeatMapper;
    private final ScheduleMapper scheduleMapper;

    public ShipService(ShipMapper shipMapper, ShipSeatMapper shipSeatMapper, ScheduleMapper scheduleMapper) {
        this.shipMapper = shipMapper;
        this.shipSeatMapper = shipSeatMapper;
        this.scheduleMapper = scheduleMapper;
    }

    /** 座位号：A1..A10, B1.. 每行 10 座。 */
    public static List<String> seatLabels(int count) {
        List<String> labels = new ArrayList<>(count);
        for (int i = 0; i < count; i++) {
            labels.add(String.valueOf((char) ('A' + i / 10)) + (i % 10 + 1));
        }
        return labels;
    }

    /** 按座位数生成全部 ship_seat 行。 */
    public static List<ShipSeat> buildSeats(Long shipId, int seatCount) {
        List<ShipSeat> seats = new ArrayList<>(seatCount);
        for (int i = 0; i < seatCount; i++) {
            ShipSeat seat = new ShipSeat();
            seat.shipId = shipId;
            seat.seatLabel = String.valueOf((char) ('A' + i / 10)) + (i % 10 + 1);
            seat.rowLabel = String.valueOf((char) ('A' + i / 10));
            seat.seatNo = i % 10 + 1;
            seats.add(seat);
        }
        return seats;
    }

    @Transactional
    public Map<String, Object> saveShip(ShipRequest req) {
        CurrentUser.requireRole("admin");
        if (req.seatCount() == null || req.seatCount() <= 0) {
            throw new BusinessException("座位数须大于 0");
        }
        if (!"普通船".equals(req.type()) && !"高速船".equals(req.type()) && !"豪华船".equals(req.type())) {
            throw new BusinessException("船舶类型不正确");
        }
        if (req.id() != null) {
            Ship ship = shipMapper.findById(req.id());
            if (ship == null || (ship.isDeleted != null && ship.isDeleted == 1)) {
                throw new BusinessException("船舶不存在");
            }
            // 改座位数只允许在无班次时改
            if (!req.seatCount().equals(ship.seatCount)) {
                if (scheduleMapper.countByShip(ship.id) > 0) {
                    throw new BusinessException("该船舶已有班次，不能修改座位数");
                }
                shipSeatMapper.deleteByShipId(ship.id);
                for (ShipSeat seat : buildSeats(ship.id, req.seatCount())) {
                    shipSeatMapper.insert(seat);
                }
            }
            ship.name = req.name();
            ship.seatCount = req.seatCount();
            ship.type = req.type();
            ship.description = req.description() == null ? "" : req.description();
            shipMapper.update(ship);
        } else {
            Ship ship = new Ship();
            ship.name = req.name();
            ship.seatCount = req.seatCount();
            ship.type = req.type();
            ship.description = req.description() == null ? "" : req.description();
            shipMapper.insert(ship);
            for (ShipSeat seat : buildSeats(ship.id, req.seatCount())) {
                shipSeatMapper.insert(seat);
            }
        }
        return Map.of("ok", true);
    }

    @Transactional
    public Map<String, Object> deleteShip(Long id) {
        CurrentUser.requireRole("admin");
        Ship ship = shipMapper.findById(id);
        if (ship == null || (ship.isDeleted != null && ship.isDeleted == 1)) {
            throw new BusinessException("船舶不存在");
        }
        if (scheduleMapper.countUnfinishedByShip(id, TimeUtil.now()) > 0) {
            throw new BusinessException("该船舶有未完成班次，不能删除");
        }
        shipMapper.softDelete(id);
        return Map.of("ok", true);
    }
}
