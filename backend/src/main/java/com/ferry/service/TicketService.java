package com.ferry.service;

import com.ferry.common.BusinessException;
import com.ferry.common.CurrentUser;
import com.ferry.common.TimeUtil;
import com.ferry.entity.CheckinRecord;
import com.ferry.entity.Schedule;
import com.ferry.entity.SysUser;
import com.ferry.entity.Ticket;
import com.ferry.entity.TicketOrder;
import com.ferry.mapper.CheckinMapper;
import com.ferry.mapper.OrderMapper;
import com.ferry.mapper.ScheduleMapper;
import com.ferry.mapper.ScheduleSeatMapper;
import com.ferry.mapper.TicketMapper;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/** 检票：票号/订单号查询校验 + 确认检票（admin/seller）。 */
@Service
public class TicketService {
    /** 发船前多少分钟开检。 */
    private static final int CHECKIN_OPEN_MINUTES = 120;
    /** 发船后多少分钟内仍可检（宽限）。 */
    private static final int CHECKIN_GRACE_MINUTES = 30;

    private final TicketMapper ticketMapper;
    private final OrderMapper orderMapper;
    private final ScheduleMapper scheduleMapper;
    private final ScheduleSeatMapper scheduleSeatMapper;
    private final CheckinMapper checkinMapper;

    public TicketService(TicketMapper ticketMapper, OrderMapper orderMapper, ScheduleMapper scheduleMapper,
                         ScheduleSeatMapper scheduleSeatMapper, CheckinMapper checkinMapper) {
        this.ticketMapper = ticketMapper;
        this.orderMapper = orderMapper;
        this.scheduleMapper = scheduleMapper;
        this.scheduleSeatMapper = scheduleSeatMapper;
        this.checkinMapper = checkinMapper;
    }

    /** GET /api/tickets/lookup?code=&scheduleId=：按票号或订单号查。 */
    public Map<String, Object> lookup(String code, Long scheduleId) {
        CurrentUser.requireRole("admin", "seller");
        if (code == null || code.isBlank()) {
            throw new BusinessException("请输入票号或订单号");
        }
        List<Ticket> rows = ticketMapper.findByTicketNo(code);
        if (rows.isEmpty()) {
            rows = ticketMapper.findByOrderNo(code);
        }
        if (rows.isEmpty()) {
            throw new BusinessException("未找到该票号或订单号");
        }
        LocalDateTime now = TimeUtil.now();
        List<Map<String, Object>> out = new ArrayList<>();
        for (Ticket t : rows) {
            TicketOrder order = orderMapper.findById(t.orderId);
            Schedule schedule = scheduleMapper.findById(t.scheduleId);
            boolean valid = true;
            String reason = "有效";
            if ("checked".equals(t.status)) {
                valid = false;
                reason = "已检票";
            } else if ("refunded".equals(t.status)) {
                valid = false;
                reason = "已退票";
            } else if ("cancelled".equals(t.status)) {
                valid = false;
                reason = "已取消";
            } else if ("locked".equals(t.status)) {
                valid = false;
                reason = "待支付";
            } else if (scheduleId != null && !scheduleId.equals(t.scheduleId)) {
                valid = false;
                reason = "非本次班次";
            } else if (schedule != null && now.isAfter(schedule.departAt.plusMinutes(CHECKIN_GRACE_MINUTES))) {
                valid = false;
                reason = "已过期";
            } else if (schedule != null && !schedule.departAt.toLocalDate().equals(now.toLocalDate())) {
                // 非当天发船：今天不能检
                valid = false;
                reason = schedule.departAt.isAfter(now)
                        ? "尚未到检票日期（" + schedule.departAt.toLocalDate() + " 发船）"
                        : "已过期";
            } else if (schedule != null && now.isBefore(schedule.departAt.minusMinutes(CHECKIN_OPEN_MINUTES))) {
                valid = false;
                reason = "尚未开始检票（发船前 " + CHECKIN_OPEN_MINUTES + " 分钟开始）";
            }
            Map<String, Object> m = new LinkedHashMap<>();
            m.put("id", t.id);
            m.put("ticketNo", t.ticketNo);
            m.put("orderNo", order == null ? "" : order.orderNo);
            m.put("scheduleId", t.scheduleId);
            m.put("seatLabel", t.seatLabel);
            m.put("passengerName", t.passengerName);
            m.put("idCard", t.idCard);
            m.put("status", t.status);
            m.put("valid", valid);
            m.put("reason", reason);
            out.add(m);
        }
        return Map.of("tickets", out);
    }

    /** POST /api/checkins：仅 sold 可检票；检票后船票 checked、写 checkin_record、座位 checked。
     *  scheduleId 可选：传入时校验「非本次班次」，防止跨班次误检。
     *  检票时间窗：仅允许检『当天发船』的班次票（发船前 CHECKIN_OPEN_MINUTES 分钟起、发船后 CHECKIN_GRACE_MINUTES 分钟内），
     *  避免今天把明天/后天的票检掉。 */
    @Transactional
    public Map<String, Object> checkin(Long ticketId, Long scheduleId) {
        SysUser me = CurrentUser.require();
        CurrentUser.requireRole("admin", "seller");
        Ticket ticket = ticketMapper.findById(ticketId);
        if (ticket == null) {
            throw new BusinessException("船票不存在");
        }
        if ("checked".equals(ticket.status)) {
            throw new BusinessException("该票已检票");
        }
        if ("refunded".equals(ticket.status)) {
            throw new BusinessException("该票已退票");
        }
        if ("cancelled".equals(ticket.status)) {
            throw new BusinessException("该票已取消");
        }
        if (!"sold".equals(ticket.status)) {
            throw new BusinessException("该票未支付，不可检票");
        }
        if (scheduleId != null && !scheduleId.equals(ticket.scheduleId)) {
            throw new BusinessException("该票非本次班次，不可检票");
        }
        Schedule schedule = scheduleMapper.findById(ticket.scheduleId);
        if (schedule == null) {
            throw new BusinessException("该票对应班次不存在");
        }
        LocalDateTime now = TimeUtil.now();
        // 只允许检"当天发船"的班次：跨日票（明天及以后）不允许今天检
        if (!schedule.departAt.toLocalDate().equals(now.toLocalDate())) {
            if (schedule.departAt.isAfter(now)) {
                throw new BusinessException("该票班次发船日期为 " + schedule.departAt.toLocalDate()
                        + "，尚未到检票日期（仅可检当天班次）");
            }
            throw new BusinessException("该票班次已过期（发船日期 " + schedule.departAt.toLocalDate() + "）");
        }
        if (now.isAfter(schedule.departAt.plusMinutes(CHECKIN_GRACE_MINUTES))) {
            throw new BusinessException("该票已过期（发船已超过 " + CHECKIN_GRACE_MINUTES + " 分钟）");
        }
        if (now.isBefore(schedule.departAt.minusMinutes(CHECKIN_OPEN_MINUTES))) {
            throw new BusinessException("该票尚未开始检票（发船前 " + CHECKIN_OPEN_MINUTES + " 分钟开始）");
        }
        // 原子更新：仅当仍为 sold 才置 checked，防止并发重复检票写多条记录
        int updated = ticketMapper.markCheckedIfSold(ticket.id, now, me.id);
        if (updated == 0) {
            throw new BusinessException("该票已检票");
        }
        CheckinRecord record = new CheckinRecord();
        record.ticketId = ticket.id;
        record.checkerId = me.id;
        record.checkedAt = now;
        checkinMapper.insert(record);
        scheduleSeatMapper.markChecked(ticket.scheduleId, ticket.seatLabel);
        List<Ticket> siblings = ticketMapper.findByOrderId(ticket.orderId);
        if (siblings.stream().allMatch(t -> "checked".equals(t.status))) {
            TicketOrder order = orderMapper.findById(ticket.orderId);
            if (order != null && "paid".equals(order.status)) {
                orderMapper.updateStatus(order.id, "checked");
            }
        }
        Map<String, Object> result = new LinkedHashMap<>();
        result.put("ok", true);
        result.put("passengerName", ticket.passengerName);
        result.put("seatLabel", ticket.seatLabel);
        return result;
    }
}
