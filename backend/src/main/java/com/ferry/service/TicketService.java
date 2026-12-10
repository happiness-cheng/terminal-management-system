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
            } else if (schedule != null && now.isAfter(schedule.departAt.plusMinutes(30))) {
                valid = false;
                reason = "已过期";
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

    /** POST /api/checkins：仅 sold 可检票；检票后船票 checked、写 checkin_record、座位 checked。 */
    @Transactional
    public Map<String, Object> checkin(Long ticketId) {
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
        if (!"sold".equals(ticket.status)) {
            throw new BusinessException("该票状态不允许检票");
        }
        Schedule schedule = scheduleMapper.findById(ticket.scheduleId);
        if (schedule != null && TimeUtil.now().isAfter(schedule.departAt.plusMinutes(30))) {
            throw new BusinessException("该票已过期");
        }
        LocalDateTime now = TimeUtil.now();
        ticketMapper.markChecked(ticket.id, now, me.id);
        CheckinRecord record = new CheckinRecord();
        record.ticketId = ticket.id;
        record.checkerId = me.id;
        record.checkedAt = now;
        checkinMapper.insert(record);
        scheduleSeatMapper.markChecked(ticket.scheduleId, ticket.seatLabel);
        List<Ticket> siblings = ticketMapper.findByOrderId(ticket.orderId);
        if (siblings.stream().allMatch(t -> "checked".equals(t.status)
                || (t.id.equals(ticket.id)))) {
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
