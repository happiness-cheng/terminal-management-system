package com.ferry.service;

import com.ferry.common.BusinessException;
import com.ferry.common.CurrentUser;
import com.ferry.common.TimeUtil;
import com.ferry.dto.Dtos.BatchScheduleRequest;
import com.ferry.dto.Dtos.ScheduleRequest;
import com.ferry.entity.Notification;
import com.ferry.entity.OpLog;
import com.ferry.entity.Route;
import com.ferry.entity.Schedule;
import com.ferry.entity.Ship;
import com.ferry.entity.ShipSeat;
import com.ferry.entity.SysUser;
import com.ferry.entity.TicketOrder;
import com.ferry.mapper.NotificationMapper;
import com.ferry.mapper.OpLogMapper;
import com.ferry.mapper.OrderMapper;
import com.ferry.mapper.RouteMapper;
import com.ferry.mapper.ScheduleMapper;
import com.ferry.mapper.ScheduleSeatMapper;
import com.ferry.mapper.ShipMapper;
import com.ferry.mapper.ShipSeatMapper;
import com.ferry.mapper.TicketMapper;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.ZoneOffset;
import java.time.format.DateTimeFormatter;
import java.time.format.DateTimeParseException;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/** 班次管理（admin）：新建/编辑、批量生成、发布、取消（自动退票）、逻辑删除。 */
@Service
public class ScheduleService {
    private final ScheduleMapper scheduleMapper;
    private final RouteMapper routeMapper;
    private final ShipMapper shipMapper;
    private final ShipSeatMapper shipSeatMapper;
    private final ScheduleSeatMapper scheduleSeatMapper;
    private final OrderMapper orderMapper;
    private final TicketMapper ticketMapper;
    private final OpLogMapper opLogMapper;
    private final NotificationMapper notificationMapper;

    public ScheduleService(ScheduleMapper scheduleMapper, RouteMapper routeMapper, ShipMapper shipMapper,
                           ShipSeatMapper shipSeatMapper, ScheduleSeatMapper scheduleSeatMapper,
                           OrderMapper orderMapper, TicketMapper ticketMapper, OpLogMapper opLogMapper,
                           NotificationMapper notificationMapper) {
        this.scheduleMapper = scheduleMapper;
        this.routeMapper = routeMapper;
        this.shipMapper = shipMapper;
        this.shipSeatMapper = shipSeatMapper;
        this.scheduleSeatMapper = scheduleSeatMapper;
        this.orderMapper = orderMapper;
        this.ticketMapper = ticketMapper;
        this.opLogMapper = opLogMapper;
        this.notificationMapper = notificationMapper;
    }

    /** 为班次初始化 schedule_seat（复制该船全部 ship_seat）；已有则跳过。 */
    @Transactional
    public void ensureSeats(Schedule schedule) {
        if (scheduleSeatMapper.countBySchedule(schedule.id) > 0) {
            return;
        }
        List<ShipSeat> seats = shipSeatMapper.findByShipId(schedule.shipId);
        if (!seats.isEmpty()) {
            scheduleSeatMapper.insertBatch(schedule.id, seats);
        }
    }

    private void rebuildSeats(Schedule schedule) {
        scheduleSeatMapper.deleteBySchedule(schedule.id);
        List<ShipSeat> seats = shipSeatMapper.findByShipId(schedule.shipId);
        if (!seats.isEmpty()) {
            scheduleSeatMapper.insertBatch(schedule.id, seats);
        }
    }

    @Transactional
    public Map<String, Object> saveSchedule(ScheduleRequest req) {
        CurrentUser.requireRole("admin");
        Route route = routeMapper.findById(req.routeId());
        if (route == null || (route.isDeleted != null && route.isDeleted == 1)) {
            throw new BusinessException("航线不存在");
        }
        Ship ship = shipMapper.findById(req.shipId());
        if (ship == null || (ship.isDeleted != null && ship.isDeleted == 1)) {
            throw new BusinessException("船舶不存在");
        }
        LocalDateTime departAt = TimeUtil.fromEpoch(req.departAt());
        // arriveAt 一律按航线 durationMin 计算
        LocalDateTime arriveAt = departAt.plusMinutes(route.durationMin);
        if (!scheduleMapper.findConflicting(req.shipId(), departAt, arriveAt, req.id()).isEmpty()) {
            throw new BusinessException("该船舶在此时段已有班次，时间冲突");
        }
        if (req.id() != null) {
            Schedule old = scheduleMapper.findById(req.id());
            if (old == null || (old.isDeleted != null && old.isDeleted == 1)) {
                throw new BusinessException("班次不存在");
            }
            if ("cancelled".equals(old.status)) {
                throw new BusinessException("已取消班次不能编辑");
            }
            if (!old.departAt.isAfter(TimeUtil.now())) {
                throw new BusinessException("班次已发船，不能修改");
            }
            boolean keyChanged = !req.routeId().equals(old.routeId) || !req.shipId().equals(old.shipId)
                    || !departAt.equals(old.departAt) || !req.priceCents().equals(old.priceCents);
            if (keyChanged && orderMapper.countActiveBySchedule(old.id) > 0) {
                throw new BusinessException("该班次已有订单，不能修改发船时间、票价或船舶");
            }
            boolean shipChanged = !req.shipId().equals(old.shipId);
            old.routeId = req.routeId();
            old.shipId = req.shipId();
            old.departAt = departAt;
            old.arriveAt = arriveAt;
            old.priceCents = req.priceCents();
            if (req.status() != null && !"cancelled".equals(req.status())) {
                old.status = req.status();
            }
            scheduleMapper.update(old);
            if (shipChanged) {
                rebuildSeats(old);
            }
        } else {
            Schedule schedule = new Schedule();
            schedule.routeId = req.routeId();
            schedule.shipId = req.shipId();
            schedule.departAt = departAt;
            schedule.arriveAt = arriveAt;
            schedule.priceCents = req.priceCents();
            schedule.status = req.status() == null ? "draft" : req.status();
            scheduleMapper.insert(schedule);
            ensureSeats(schedule);
        }
        return Map.of("ok", true);
    }

    /**
     * 批量生成班次：日期范围最多 62 天，冲突跳过；新建班次 status=selling，并初始化座位。
     * depart 计算与旧版 JS 一致：日期 UTC 午夜 + 时刻 + tzOffsetMinutes。
     */
    @Transactional
    public Map<String, Object> batchSchedules(BatchScheduleRequest req) {
        CurrentUser.requireRole("admin");
        Route route = routeMapper.findById(req.routeId());
        if (route == null || (route.isDeleted != null && route.isDeleted == 1)) {
            throw new BusinessException("航线不存在");
        }
        Ship ship = shipMapper.findById(req.shipId());
        if (ship == null || (ship.isDeleted != null && ship.isDeleted == 1)) {
            throw new BusinessException("船舶不存在");
        }
        LocalDate start;
        LocalDate end;
        try {
            start = LocalDate.parse(req.startDate(), DateTimeFormatter.ISO_LOCAL_DATE);
            end = LocalDate.parse(req.endDate(), DateTimeFormatter.ISO_LOCAL_DATE);
        } catch (DateTimeParseException e) {
            throw new BusinessException("日期范围不正确");
        }
        if (end.isBefore(start)) {
            throw new BusinessException("日期范围不正确");
        }
        if (end.toEpochDay() - start.toEpochDay() > 61) {
            throw new BusinessException("日期范围最多 62 天");
        }
        int tzOffset = req.tzOffsetMinutes() == null ? 0 : req.tzOffsetMinutes();
        List<ShipSeat> seats = shipSeatMapper.findByShipId(ship.id);
        int created = 0;
        int skipped = 0;
        List<Schedule> batchCreated = new ArrayList<>();
        for (LocalDate day = start; !day.isAfter(end); day = day.plusDays(1)) {
            for (String time : req.times()) {
                String[] hm = time.split(":");
                int hour;
                int minute;
                try {
                    hour = Integer.parseInt(hm[0]);
                    minute = hm.length > 1 ? Integer.parseInt(hm[1]) : 0;
                } catch (NumberFormatException e) {
                    throw new BusinessException("发船时刻不正确：" + time);
                }
                long departEpoch = day.atStartOfDay().toEpochSecond(ZoneOffset.UTC) * 1000L
                        + (hour * 60L + minute + tzOffset) * 60000L;
                LocalDateTime depart = TimeUtil.fromEpoch(departEpoch);
                LocalDateTime arrive = depart.plusMinutes(route.durationMin);
                boolean conflict = !scheduleMapper.findConflicting(ship.id, depart, arrive, null).isEmpty()
                        || batchCreated.stream().anyMatch(s -> depart.isBefore(s.arriveAt)
                        && arrive.isAfter(s.departAt));
                if (conflict) {
                    skipped++;
                    continue;
                }
                Schedule schedule = new Schedule();
                schedule.routeId = route.id;
                schedule.shipId = ship.id;
                schedule.departAt = depart;
                schedule.arriveAt = arrive;
                schedule.priceCents = req.priceCents();
                schedule.status = "selling";
                scheduleMapper.insert(schedule);
                if (!seats.isEmpty()) {
                    scheduleSeatMapper.insertBatch(schedule.id, seats);
                }
                batchCreated.add(schedule);
                created++;
            }
        }
        Map<String, Object> result = new LinkedHashMap<>();
        result.put("created", created);
        result.put("skipped", skipped);
        return result;
    }

    @Transactional
    public Map<String, Object> publishSchedule(Long id) {
        CurrentUser.requireRole("admin");
        Schedule schedule = scheduleMapper.findById(id);
        if (schedule == null || (schedule.isDeleted != null && schedule.isDeleted == 1)) {
            throw new BusinessException("班次不存在");
        }
        if (!"draft".equals(schedule.status)) {
            throw new BusinessException("仅草稿班次可发布");
        }
        scheduleMapper.updateStatus(id, "selling");
        return Map.of("ok", true);
    }

    /**
     * 取消班次（事务内）：paid 订单改 refunded、船票 refunded、写 op_log refund“班次取消自动退票”、
     * 释放座位、给每个受影响乘客写 notification；pending 订单改 cancelled、船票 cancelled、释放座位。
     */
    @Transactional
    public Map<String, Object> cancelSchedule(Long id) {
        SysUser me = CurrentUser.require();
        CurrentUser.requireRole("admin");
        Schedule schedule = scheduleMapper.findById(id);
        if (schedule == null || (schedule.isDeleted != null && schedule.isDeleted == 1)) {
            throw new BusinessException("班次不存在");
        }
        if ("cancelled".equals(schedule.status)) {
            throw new BusinessException("班次已取消");
        }
        if (!schedule.departAt.isAfter(TimeUtil.now())) {
            throw new BusinessException("班次已发船，不能取消");
        }
        Route route = routeMapper.findById(schedule.routeId);
        String scheduleDesc = (route == null ? "" : route.name + " ")
                + DateTimeFormatter.ofPattern("yyyy-MM-dd HH:mm").format(schedule.departAt);
        int refundedOrders = 0;
        int refundCents = 0;
        LocalDateTime now = TimeUtil.now();
        for (TicketOrder order : orderMapper.findPaidBySchedule(id)) {
            orderMapper.updateStatus(order.id, "refunded");
            ticketMapper.updateStatusByOrder(order.id, "refunded");
            OpLog log = new OpLog();
            log.type = "refund";
            log.orderId = order.id;
            log.amountCents = order.totalCents;
            log.reason = "班次取消自动退票";
            log.operatorId = me.id;
            log.createdAt = now;
            opLogMapper.insert(log);
            scheduleSeatMapper.releaseByOrder(order.id);
            Notification notification = new Notification();
            notification.userId = order.userId;
            notification.orderId = order.id;
            notification.scheduleId = id;
            notification.type = "schedule_cancel";
            notification.content = "班次【" + scheduleDesc + "】已取消，订单 " + order.orderNo + " 已自动全额退票";
            notificationMapper.insert(notification);
            refundedOrders++;
            refundCents += order.totalCents;
        }
        for (TicketOrder order : orderMapper.findPendingBySchedule(id)) {
            orderMapper.updateStatus(order.id, "cancelled");
            ticketMapper.updateStatusByOrder(order.id, "cancelled");
            scheduleSeatMapper.releaseByOrder(order.id);
            Notification notification = new Notification();
            notification.userId = order.userId;
            notification.orderId = order.id;
            notification.scheduleId = id;
            notification.type = "schedule_cancel";
            notification.content = "班次【" + scheduleDesc + "】已取消，订单 " + order.orderNo + " 已取消";
            notificationMapper.insert(notification);
        }
        scheduleSeatMapper.releaseOrphanLocksBySchedule(id);
        scheduleMapper.updateStatus(id, "cancelled");
        Map<String, Object> result = new LinkedHashMap<>();
        result.put("refundedOrders", refundedOrders);
        result.put("refundCents", refundCents);
        return result;
    }

    @Transactional
    public Map<String, Object> deleteSchedule(Long id) {
        CurrentUser.requireRole("admin");
        Schedule schedule = scheduleMapper.findById(id);
        if (schedule == null || (schedule.isDeleted != null && schedule.isDeleted == 1)) {
            throw new BusinessException("班次不存在");
        }
        if (!"cancelled".equals(schedule.status)) {
            throw new BusinessException("请先取消班次");
        }
        if (orderMapper.countUnfinishedBySchedule(id) > 0) {
            throw new BusinessException("该班次有未完成订单，不能删除");
        }
        scheduleMapper.softDelete(id);
        return Map.of("ok", true);
    }

    /** 分页：GET /api/schedules?page=&size=&routeId=&shipId=&date=，返回 {total, page, size, rows}。 */
    public Map<String, Object> listPage(int page, int size, Long routeId, Long shipId, String date) {
        LocalDateTime dayStart = null;
        LocalDateTime dayEnd = null;
        if (date != null && !date.isBlank()) {
            try {
                LocalDate day = LocalDate.parse(date, DateTimeFormatter.ISO_LOCAL_DATE);
                dayStart = day.atStartOfDay();
                dayEnd = day.plusDays(1).atStartOfDay();
            } catch (DateTimeParseException e) {
                throw new BusinessException("日期不正确");
            }
        }
        int offset = Math.max(0, (page - 1) * size);
        List<Map<String, Object>> rows = scheduleMapper.listPage(routeId, shipId, dayStart, dayEnd, offset, size);
        int total = scheduleMapper.countPage(routeId, shipId, dayStart, dayEnd);
        for (Map<String, Object> row : rows) {
            convertEpochs(row);
        }
        Map<String, Object> result = new LinkedHashMap<>();
        result.put("total", total);
        result.put("page", page);
        result.put("size", size);
        result.put("rows", rows);
        return result;
    }

    /** 把分页行里的 LocalDateTime 转 epoch 毫秒（原地修改）。 */
    static void convertEpochs(Map<String, Object> row) {
        for (String key : List.of("departAt", "arriveAt", "createdAt", "paidAt", "expireAt")) {
            Object v = row.get(key);
            if (v instanceof LocalDateTime t) {
                row.put(key, TimeUtil.toEpoch(t));
            }
        }
    }
}
