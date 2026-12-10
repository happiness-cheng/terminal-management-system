package com.ferry.service;

import com.ferry.common.BusinessException;
import com.ferry.common.CurrentUser;
import com.ferry.common.TimeUtil;
import com.ferry.common.ValidationUtil;
import com.ferry.dto.Dtos.ChangeRequest;
import com.ferry.dto.Dtos.CreateOrderRequest;
import com.ferry.dto.Dtos.PassengerDto;
import com.ferry.dto.Dtos.RefundRequest;
import com.ferry.dto.Dtos.SeatHoldRequest;
import com.ferry.entity.OpLog;
import com.ferry.entity.Schedule;
import com.ferry.entity.ScheduleSeat;
import com.ferry.entity.SysUser;
import com.ferry.entity.Ticket;
import com.ferry.entity.TicketOrder;
import com.ferry.mapper.OpLogMapper;
import com.ferry.mapper.OrderMapper;
import com.ferry.mapper.ScheduleMapper;
import com.ferry.mapper.ScheduleSeatMapper;
import com.ferry.mapper.TicketMapper;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.format.DateTimeFormatter;
import java.time.format.DateTimeParseException;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.concurrent.ThreadLocalRandom;

/**
 * 座位锁定与订单：hold / 下单 / 支付 / 取消 / 退票 / 改签。
 * 关键写操作均为事务方法，座位行用 SELECT ... FOR UPDATE 行级锁。
 * 锁座与待支付订单均为 5 分钟超时。
 */
@Service
public class OrderService {
    private static final int HOLD_MINUTES = 5;
    private static final int MAX_SEATS = 5;

    private final OrderMapper orderMapper;
    private final TicketMapper ticketMapper;
    private final ScheduleMapper scheduleMapper;
    private final ScheduleSeatMapper scheduleSeatMapper;
    private final OpLogMapper opLogMapper;
    private final ScheduleService scheduleService;
    private final ExpiryService expiryService;

    public OrderService(OrderMapper orderMapper, TicketMapper ticketMapper, ScheduleMapper scheduleMapper,
                        ScheduleSeatMapper scheduleSeatMapper, OpLogMapper opLogMapper,
                        ScheduleService scheduleService, ExpiryService expiryService) {
        this.orderMapper = orderMapper;
        this.ticketMapper = ticketMapper;
        this.scheduleMapper = scheduleMapper;
        this.scheduleSeatMapper = scheduleSeatMapper;
        this.opLogMapper = opLogMapper;
        this.scheduleService = scheduleService;
        this.expiryService = expiryService;
    }

    private static String codeNo(String prefix) {
        String rand = String.format("%08d", ThreadLocalRandom.current().nextInt(100000000));
        return prefix + TimeUtil.now().format(TimeUtil.ORDER_NO_FMT) + rand;
    }

    /** 座位是否可被当前用户占用：available，或自己锁定且未过期。过期锁定视为可用。 */
    private boolean seatFreeForMe(ScheduleSeat row, SysUser me, LocalDateTime now) {
        if ("available".equals(row.status)) {
            return true;
        }
        if ("locked".equals(row.status) && me.id.equals(row.lockedBy)
                && row.lockedUntil != null && row.lockedUntil.isAfter(now)) {
            return true;
        }
        return false;
    }

    /** POST /api/seats/hold：事务内 SELECT ... FOR UPDATE，锁定 5 分钟。 */
    @Transactional
    public Map<String, Object> holdSeats(SeatHoldRequest req) {
        SysUser me = CurrentUser.require();
        expiryService.expireAndAdvance();
        Schedule schedule = scheduleMapper.findById(req.scheduleId());
        if (schedule == null || (schedule.isDeleted != null && schedule.isDeleted == 1)) {
            throw new BusinessException("班次不存在");
        }
        scheduleService.ensureSeats(schedule);
        LocalDateTime now = TimeUtil.now();
        LocalDateTime lockedUntil = now.plusMinutes(HOLD_MINUTES);
        List<ScheduleSeat> rows = scheduleSeatMapper.lockByScheduleAndLabels(req.scheduleId(), req.seats());
        if (rows.size() != new HashSet<>(req.seats()).size()) {
            throw new BusinessException("座位不存在");
        }
        for (ScheduleSeat row : rows) {
            if (!seatFreeForMe(row, me, now)) {
                throw new BusinessException("座位 " + row.seatLabel + " 已被占用");
            }
        }
        for (ScheduleSeat row : rows) {
            row.status = "locked";
            row.lockedUntil = lockedUntil;
            row.lockedBy = me.id;
            scheduleSeatMapper.updateSeat(row);
        }
        Map<String, Object> result = new LinkedHashMap<>();
        result.put("ok", true);
        result.put("lockedUntil", TimeUtil.toEpoch(lockedUntil));
        return result;
    }

    /** POST /api/orders：事务 + 行级锁。 */
    @Transactional
    public Map<String, Object> createOrder(CreateOrderRequest req) {
        SysUser me = CurrentUser.require();
        expiryService.expireAndAdvance();
        if (req.seats() == null || req.seats().isEmpty() || req.seats().size() > MAX_SEATS) {
            throw new BusinessException("每次最多购买 5 张票");
        }
        if (req.passengers() == null || req.seats().size() != req.passengers().size()) {
            throw new BusinessException("座位与乘客信息数量不一致");
        }
        if (new HashSet<>(req.seats()).size() != req.seats().size()) {
            throw new BusinessException("座位重复");
        }
        Set<String> idCards = new HashSet<>();
        for (PassengerDto p : req.passengers()) {
            ValidationUtil.requireIdCard(p.idCard());
            ValidationUtil.requirePhone(p.phone());
            if (!idCards.add(p.idCard())) {
                throw new BusinessException("同一身份证号同一班次只能购买一张票");
            }
        }
        Schedule schedule = scheduleMapper.findById(req.scheduleId());
        if (schedule == null || (schedule.isDeleted != null && schedule.isDeleted == 1)) {
            throw new BusinessException("班次不存在");
        }
        if (!"selling".equals(schedule.status)) {
            throw new BusinessException("该班次未在售票");
        }
        LocalDateTime now = TimeUtil.now();
        if (!schedule.departAt.isAfter(now)) {
            throw new BusinessException("该班次已发船");
        }
        scheduleService.ensureSeats(schedule);
        // 行级锁：锁定本次要买的座位行
        List<ScheduleSeat> rows = scheduleSeatMapper.lockByScheduleAndLabels(req.scheduleId(), req.seats());
        if (rows.size() != req.seats().size()) {
            throw new BusinessException("座位不存在");
        }
        Map<String, ScheduleSeat> rowByLabel = new LinkedHashMap<>();
        for (ScheduleSeat row : rows) {
            rowByLabel.put(row.seatLabel, row);
        }
        for (String label : req.seats()) {
            ScheduleSeat row = rowByLabel.get(label);
            if (row == null) {
                throw new BusinessException("座位 " + label + " 不存在");
            }
            if (!seatFreeForMe(row, me, now)) {
                throw new BusinessException("座位 " + label + " 已被占用，请重新选座");
            }
        }
        // 一人一班次一票：同一身份证在该班次已有 sold/checked/locked 船票
        for (PassengerDto p : req.passengers()) {
            List<Ticket> existed = ticketMapper.findActiveByScheduleAndIdCard(schedule.id, p.idCard());
            if (!existed.isEmpty()) {
                throw new BusinessException("乘客 " + p.name() + " 已购买本班次船票（"
                        + existed.get(0).seatLabel + "座），一人一班次限购一张；如需为他人购票，请修改乘客信息");
            }
        }
        boolean payNow = Boolean.TRUE.equals(req.payNow()) && !"passenger".equals(me.role);
        int total = schedule.priceCents * req.seats().size();
        TicketOrder order = new TicketOrder();
        order.orderNo = codeNo("DD");
        order.userId = me.id;
        order.sellerId = "passenger".equals(me.role) ? null : me.id;
        order.scheduleId = schedule.id;
        order.totalCents = total;
        order.status = payNow ? "paid" : "pending";
        order.createdAt = now;
        order.paidAt = payNow ? now : null;
        order.expireAt = payNow ? null : now.plusMinutes(HOLD_MINUTES);
        orderMapper.insert(order);
        List<String> ticketNos = new ArrayList<>();
        for (int i = 0; i < req.seats().size(); i++) {
            PassengerDto p = req.passengers().get(i);
            ScheduleSeat row = rowByLabel.get(req.seats().get(i));
            Ticket ticket = new Ticket();
            ticket.ticketNo = codeNo("TK");
            ticket.orderId = order.id;
            ticket.scheduleId = schedule.id;
            ticket.scheduleSeatId = row == null ? null : row.id;
            ticket.seatLabel = req.seats().get(i);
            ticket.passengerName = p.name();
            ticket.idCard = p.idCard();
            ticket.phone = p.phone();
            ticket.priceCents = schedule.priceCents;
            ticket.status = payNow ? "sold" : "locked";
            ticketMapper.insert(ticket);
            ticketNos.add(ticket.ticketNo);
            if (row != null) {
                row.status = payNow ? "sold" : "locked";
                row.lockedUntil = payNow ? null : now.plusMinutes(HOLD_MINUTES);
                row.lockedBy = payNow ? null : me.id;
                row.orderId = order.id;
                scheduleSeatMapper.updateSeat(row);
            }
        }
        Map<String, Object> result = new LinkedHashMap<>();
        result.put("orderId", order.id);
        result.put("orderNo", order.orderNo);
        result.put("totalCents", total);
        result.put("expireAt", TimeUtil.toEpoch(order.expireAt));
        result.put("ticketNos", ticketNos);
        return result;
    }

    /** POST /api/orders/{id}/pay：仅 pending 可支付，乘客只能付自己的。 */
    @Transactional
    public Map<String, Object> payOrder(Long id) {
        SysUser me = CurrentUser.require();
        expiryService.expireAndAdvance();
        TicketOrder order = orderMapper.findById(id);
        if (order == null) {
            throw new BusinessException("订单不存在");
        }
        if ("passenger".equals(me.role) && !me.id.equals(order.userId)) {
            throw new BusinessException("无权限操作此订单");
        }
        if (!"pending".equals(order.status)) {
            throw new BusinessException("订单状态不允许支付");
        }
        orderMapper.markPaid(id, TimeUtil.now());
        ticketMapper.updateStatusByOrderAndStatus(id, "locked", "sold");
        scheduleSeatMapper.markSoldByOrder(id);
        return Map.of("ok", true);
    }

    /** POST /api/orders/{id}/cancel：仅 pending，座位释放，船票 cancelled。 */
    @Transactional
    public Map<String, Object> cancelOrder(Long id) {
        SysUser me = CurrentUser.require();
        TicketOrder order = orderMapper.findById(id);
        if (order == null) {
            throw new BusinessException("订单不存在");
        }
        if ("passenger".equals(me.role) && !me.id.equals(order.userId)) {
            throw new BusinessException("无权限操作此订单");
        }
        if (!"pending".equals(order.status)) {
            throw new BusinessException("仅待支付订单可取消");
        }
        orderMapper.updateStatus(id, "cancelled");
        ticketMapper.updateStatusByOrder(id, "cancelled");
        scheduleSeatMapper.releaseByOrder(id);
        return Map.of("ok", true);
    }

    /** POST /api/orders/{id}/refund：仅 paid；发船前>=2h 全额，<2h 扣 20%，已发船不可退。 */
    @Transactional
    public Map<String, Object> refundOrder(Long id, RefundRequest req) {
        SysUser me = CurrentUser.require();
        TicketOrder order = orderMapper.findById(id);
        if (order == null) {
            throw new BusinessException("订单不存在");
        }
        if ("passenger".equals(me.role) && !me.id.equals(order.userId)) {
            throw new BusinessException("无权限操作此订单");
        }
        if ("seller".equals(me.role) && !me.id.equals(order.sellerId) && !me.id.equals(order.userId)) {
            throw new BusinessException("只能办理自己售出的订单退票");
        }
        if (!"paid".equals(order.status)) {
            throw new BusinessException("仅已支付且未检票订单可退票");
        }
        if (ticketMapper.countCheckedByOrder(id) > 0) {
            throw new BusinessException("仅已支付且未检票订单可退票");
        }
        Schedule schedule = scheduleMapper.findById(order.scheduleId);
        LocalDateTime now = TimeUtil.now();
        if (schedule == null || !schedule.departAt.isAfter(now)) {
            throw new BusinessException("已发船，不可退票");
        }
        boolean full = !schedule.departAt.isBefore(now.plusHours(2));
        int refund = full ? order.totalCents : (int) Math.round(order.totalCents * 0.8);
        orderMapper.updateStatus(id, "refunded");
        ticketMapper.updateStatusByOrder(id, "refunded");
        scheduleSeatMapper.releaseByOrder(id);
        OpLog log = new OpLog();
        log.type = "refund";
        log.orderId = id;
        log.amountCents = refund;
        log.reason = req == null || req.reason() == null || req.reason().isBlank() ? "乘客退票" : req.reason();
        log.operatorId = me.id;
        log.createdAt = now;
        opLogMapper.insert(log);
        Map<String, Object> result = new LinkedHashMap<>();
        result.put("refundCents", refund);
        result.put("feeCents", order.totalCents - refund);
        return result;
    }

    /** POST /api/orders/{id}/change：仅 paid 且未检票，发船前>=1h，座位数与原票数一致。 */
    @Transactional
    public Map<String, Object> changeOrder(Long id, ChangeRequest req) {
        SysUser me = CurrentUser.require();
        expiryService.expireAndAdvance();
        TicketOrder order = orderMapper.findById(id);
        if (order == null) {
            throw new BusinessException("订单不存在");
        }
        if ("passenger".equals(me.role) && !me.id.equals(order.userId)) {
            throw new BusinessException("无权限操作此订单");
        }
        if (!"paid".equals(order.status)) {
            throw new BusinessException("仅已支付且未检票订单可改签");
        }
        if (ticketMapper.countCheckedByOrder(id) > 0) {
            throw new BusinessException("仅已支付且未检票订单可改签");
        }
        Schedule oldSchedule = scheduleMapper.findById(order.scheduleId);
        LocalDateTime now = TimeUtil.now();
        if (oldSchedule == null || oldSchedule.departAt.isBefore(now.plusHours(1))) {
            throw new BusinessException("发船前 1 小时内不可改签");
        }
        Schedule newSchedule = scheduleMapper.findById(req.newScheduleId());
        if (newSchedule == null || (newSchedule.isDeleted != null && newSchedule.isDeleted == 1)) {
            throw new BusinessException("新班次不存在");
        }
        if (newSchedule.id.equals(order.scheduleId)) {
            throw new BusinessException("请选择不同的班次");
        }
        if (!"selling".equals(newSchedule.status) || !newSchedule.departAt.isAfter(now)) {
            throw new BusinessException("新班次不可售票");
        }
        List<Ticket> oldTickets = ticketMapper.findByOrderId(id);
        if (req.seats().size() != oldTickets.size()) {
            throw new BusinessException("需选择 " + oldTickets.size() + " 个座位");
        }
        if (new HashSet<>(req.seats()).size() != req.seats().size()) {
            throw new BusinessException("座位重复");
        }
        scheduleService.ensureSeats(newSchedule);
        List<ScheduleSeat> rows = scheduleSeatMapper.lockByScheduleAndLabels(newSchedule.id, req.seats());
        if (rows.size() != req.seats().size()) {
            throw new BusinessException("座位不存在");
        }
        Map<String, ScheduleSeat> rowByLabel = new LinkedHashMap<>();
        for (ScheduleSeat row : rows) {
            rowByLabel.put(row.seatLabel, row);
        }
        for (String label : req.seats()) {
            ScheduleSeat row = rowByLabel.get(label);
            if (row == null) {
                throw new BusinessException("座位 " + label + " 不存在");
            }
            if (!seatFreeForMe(row, me, now)) {
                throw new BusinessException("座位 " + label + " 已被占用");
            }
        }
        for (Ticket oldTicket : oldTickets) {
            if (!ticketMapper.findActiveByScheduleAndIdCard(newSchedule.id, oldTicket.idCard).isEmpty()) {
                throw new BusinessException("该乘客已购买新班次船票");
            }
        }
        int newTotal = newSchedule.priceCents * req.seats().size();
        TicketOrder newOrder = new TicketOrder();
        newOrder.orderNo = codeNo("DD");
        newOrder.userId = order.userId;
        newOrder.sellerId = order.sellerId;
        newOrder.scheduleId = newSchedule.id;
        newOrder.totalCents = newTotal;
        newOrder.status = "paid";
        newOrder.createdAt = now;
        newOrder.paidAt = now;
        newOrder.expireAt = null;
        orderMapper.insert(newOrder);
        for (int i = 0; i < req.seats().size(); i++) {
            Ticket oldTicket = oldTickets.get(i);
            ScheduleSeat row = rowByLabel.get(req.seats().get(i));
            Ticket ticket = new Ticket();
            ticket.ticketNo = codeNo("TK");
            ticket.orderId = newOrder.id;
            ticket.scheduleId = newSchedule.id;
            ticket.scheduleSeatId = row == null ? null : row.id;
            ticket.seatLabel = req.seats().get(i);
            ticket.passengerName = oldTicket.passengerName;
            ticket.idCard = oldTicket.idCard;
            ticket.phone = oldTicket.phone;
            ticket.priceCents = newSchedule.priceCents;
            ticket.status = "sold";
            ticketMapper.insert(ticket);
            if (row != null) {
                row.status = "sold";
                row.lockedUntil = null;
                row.lockedBy = null;
                row.orderId = newOrder.id;
                scheduleSeatMapper.updateSeat(row);
            }
        }
        int diff = newTotal - order.totalCents;
        orderMapper.updateStatus(id, "changed");
        ticketMapper.updateStatusByOrder(id, "cancelled");
        scheduleSeatMapper.releaseByOrder(id);
        OpLog log = new OpLog();
        log.type = "change";
        log.orderId = id;
        log.amountCents = diff;
        log.reason = "改签至订单 " + newOrder.orderNo;
        log.operatorId = me.id;
        log.createdAt = now;
        opLogMapper.insert(log);
        Map<String, Object> result = new LinkedHashMap<>();
        result.put("newOrderNo", newOrder.orderNo);
        result.put("diffCents", diff);
        return result;
    }

    /** 分页：GET /api/orders?page=&size=&status=&keyword=&date=，返回 {total, page, size, rows}。
     *  权限：admin 看全部；seller 只看自己售出（seller_id=me）或自己下单（user_id=me）的；
     *  passenger 只看自己（user_id=me）的订单。 */
    public Map<String, Object> listPage(int page, int size, String status, String keyword, String date) {
        SysUser me = CurrentUser.require();
        Long scopeUserId = null;
        Long scopeSellerId = null;
        if ("passenger".equals(me.role)) {
            scopeUserId = me.id;
        } else if ("seller".equals(me.role)) {
            scopeSellerId = me.id;
        }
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
        List<Map<String, Object>> rows = orderMapper.listPage(status, keyword, dayStart, dayEnd,
                scopeUserId, scopeSellerId, offset, size);
        int total = orderMapper.countPage(status, keyword, dayStart, dayEnd, scopeUserId, scopeSellerId);
        for (Map<String, Object> row : rows) {
            ScheduleService.convertEpochs(row);
        }
        Map<String, Object> result = new LinkedHashMap<>();
        result.put("total", total);
        result.put("page", page);
        result.put("size", size);
        result.put("rows", rows);
        return result;
    }
}
