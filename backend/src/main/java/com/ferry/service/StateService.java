package com.ferry.service;

import com.ferry.common.CurrentUser;
import com.ferry.common.TimeUtil;
import com.ferry.entity.OpLog;
import com.ferry.entity.Route;
import com.ferry.entity.Schedule;
import com.ferry.entity.Ship;
import com.ferry.entity.SysUser;
import com.ferry.entity.Ticket;
import com.ferry.entity.TicketOrder;
import com.ferry.mapper.CheckinMapper;
import com.ferry.mapper.OpLogMapper;
import com.ferry.mapper.RouteMapper;
import com.ferry.mapper.ScheduleMapper;
import com.ferry.mapper.ShipMapper;
import com.ferry.mapper.TicketMapper;
import com.ferry.mapper.OrderMapper;
import com.ferry.mapper.UserMapper;
import org.springframework.stereotype.Service;

import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.stream.Collectors;

/**
 * GET /api/state：与旧版 JS store.getState 完全相同的字段与形状，日期全部 epoch 毫秒。
 * 调用时先执行一次过期处理（懒过期）。
 * 权限过滤：admin 看全部；seller 看自己售出的订单（seller_id=me 或 user_id=me）及自己和乘客的
 * 公开信息（其他用户手机号身份证置空）；passenger 只看自己订单/船票，checkins/log 只看与自己订单相关的。
 */
@Service
public class StateService {
    private final ExpiryService expiryService;
    private final UserMapper userMapper;
    private final RouteMapper routeMapper;
    private final ShipMapper shipMapper;
    private final ScheduleMapper scheduleMapper;
    private final OrderMapper orderMapper;
    private final TicketMapper ticketMapper;
    private final CheckinMapper checkinMapper;
    private final OpLogMapper opLogMapper;

    public StateService(ExpiryService expiryService, UserMapper userMapper, RouteMapper routeMapper,
                        ShipMapper shipMapper, ScheduleMapper scheduleMapper, OrderMapper orderMapper,
                        TicketMapper ticketMapper, CheckinMapper checkinMapper, OpLogMapper opLogMapper) {
        this.expiryService = expiryService;
        this.userMapper = userMapper;
        this.routeMapper = routeMapper;
        this.shipMapper = shipMapper;
        this.scheduleMapper = scheduleMapper;
        this.orderMapper = orderMapper;
        this.ticketMapper = ticketMapper;
        this.checkinMapper = checkinMapper;
        this.opLogMapper = opLogMapper;
    }

    public Map<String, Object> getState() {
        expiryService.expireAndAdvance();
        SysUser me = CurrentUser.require();
        boolean isAdmin = "admin".equals(me.role);
        boolean isStaff = !"passenger".equals(me.role);

        List<SysUser> allUsers = userMapper.findAll();
        List<Route> routes = routeMapper.findAllActive();
        List<Ship> ships = shipMapper.findAllActive();
        List<Schedule> schedules = scheduleMapper.findAllActive();
        // 订单按 created_at 倒序：Mapper 全量取后由 Service 按角色过滤
        List<Ticket> allTickets = ticketMapper.findAll();
        List<OpLog> logs = opLogMapper.findAll();

        // 可见订单
        List<TicketOrder> visibleOrders;
        if (isAdmin) {
            visibleOrders = orderMapper.findAllForState();
        } else if ("seller".equals(me.role)) {
            visibleOrders = orderMapper.findAllForState().stream()
                    .filter(o -> me.id.equals(o.sellerId) || me.id.equals(o.userId))
                    .collect(Collectors.toList());
        } else {
            visibleOrders = orderMapper.findAllForState().stream()
                    .filter(o -> me.id.equals(o.userId))
                    .collect(Collectors.toList());
        }
        visibleOrders.sort((a, b) -> b.createdAt.compareTo(a.createdAt));
        Set<Long> visibleOrderIds = visibleOrders.stream().map(o -> o.id).collect(Collectors.toSet());
        List<Ticket> visibleTickets = allTickets.stream()
                .filter(t -> visibleOrderIds.contains(t.orderId))
                .collect(Collectors.toList());

        // 用户列表：admin 看全部；其余只看自己和售票员，且非本人手机号身份证置空
        List<Map<String, Object>> usersOut = new ArrayList<>();
        for (SysUser u : allUsers) {
            if (!isAdmin && !u.id.equals(me.id) && !"seller".equals(u.role)) {
                continue;
            }
            Map<String, Object> p = AuthService.pubUser(u);
            if (!isAdmin && !u.id.equals(me.id)) {
                p.put("phone", "");
                p.put("idCard", "");
            }
            usersOut.add(p);
        }

        // occupied：全部船票，sold/checked -> sold，locked -> locked
        List<Map<String, Object>> occupied = new ArrayList<>();
        for (Ticket t : allTickets) {
            if ("sold".equals(t.status) || "checked".equals(t.status)) {
                occupied.add(Map.of("scheduleId", t.scheduleId, "seatLabel", t.seatLabel, "state", "sold"));
            } else if ("locked".equals(t.status)) {
                occupied.add(Map.of("scheduleId", t.scheduleId, "seatLabel", t.seatLabel, "state", "locked"));
            }
        }

        // checkins：staff 看全部；passenger 只看与自己订单相关的
        List<Map<String, Object>> checkinsOut = new ArrayList<>();
        List<Map<String, Object>> checkinsWithOrder = checkinMapper.findAllWithOrder();
        for (Map<String, Object> c : checkinsWithOrder) {
            if (!isStaff && !visibleOrderIds.contains(toLong(c.get("orderId")))) {
                continue;
            }
            Map<String, Object> m = new LinkedHashMap<>();
            m.put("id", c.get("id"));
            m.put("ticketId", c.get("ticketId"));
            m.put("checkerId", c.get("checkerId"));
            m.put("checkedAt", toEpoch(c.get("checkedAt")));
            checkinsOut.add(m);
        }

        // logs：passenger 只看与自己订单相关的
        List<Map<String, Object>> logsOut = new ArrayList<>();
        for (OpLog l : logs) {
            if (!isStaff && (l.orderId == null || !visibleOrderIds.contains(l.orderId))) {
                continue;
            }
            logsOut.add(logRow(l));
        }

        // allTickets / allOrders：仅 staff
        List<Map<String, Object>> allTicketsOut = new ArrayList<>();
        List<Map<String, Object>> allOrdersOut = new ArrayList<>();
        if (isStaff) {
            for (Ticket t : allTickets) {
                Map<String, Object> m = new LinkedHashMap<>();
                m.put("id", t.id);
                m.put("scheduleId", t.scheduleId);
                m.put("orderId", t.orderId);
                m.put("status", t.status);
                m.put("priceCents", t.priceCents);
                m.put("passengerName", t.passengerName);
                m.put("seatLabel", t.seatLabel);
                m.put("ticketNo", t.ticketNo);
                m.put("checkedAt", TimeUtil.toEpoch(t.checkedAt));
                m.put("checkerId", t.checkerId);
                allTicketsOut.add(m);
            }
            for (TicketOrder o : orderMapper.findAllForState()) {
                Map<String, Object> m = new LinkedHashMap<>();
                m.put("id", o.id);
                m.put("orderNo", o.orderNo);
                m.put("userId", o.userId);
                m.put("sellerId", o.sellerId);
                m.put("scheduleId", o.scheduleId);
                m.put("totalCents", o.totalCents);
                m.put("status", o.status);
                m.put("createdAt", TimeUtil.toEpoch(o.createdAt));
                m.put("paidAt", TimeUtil.toEpoch(o.paidAt));
                allOrdersOut.add(m);
            }
            allOrdersOut.sort((a, b) -> Long.compare(
                    (Long) b.get("createdAt"), (Long) a.get("createdAt")));
        }

        Map<String, Object> state = new LinkedHashMap<>();
        state.put("me", AuthService.pubUser(me));
        state.put("users", usersOut);
        state.put("routes", routes.stream().map(StateService::routeRow).collect(Collectors.toList()));
        state.put("ships", ships.stream().map(StateService::shipRow).collect(Collectors.toList()));
        state.put("schedules", schedules.stream().map(StateService::scheduleRow).collect(Collectors.toList()));
        state.put("orders", visibleOrders.stream().map(StateService::orderRow).collect(Collectors.toList()));
        state.put("tickets", visibleTickets.stream().map(StateService::ticketRow).collect(Collectors.toList()));
        state.put("occupied", occupied);
        state.put("checkins", checkinsOut);
        state.put("logs", logsOut);
        state.put("allTickets", allTicketsOut);
        state.put("allOrders", allOrdersOut);
        return state;
    }

    private static Map<String, Object> routeRow(Route r) {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("id", r.id);
        m.put("name", r.name);
        m.put("fromPort", r.fromPort);
        m.put("toPort", r.toPort);
        m.put("durationMin", r.durationMin);
        m.put("description", r.description);
        return m;
    }

    private static Map<String, Object> shipRow(Ship s) {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("id", s.id);
        m.put("name", s.name);
        m.put("seatCount", s.seatCount);
        m.put("type", s.type);
        m.put("description", s.description);
        return m;
    }

    private static Map<String, Object> scheduleRow(Schedule s) {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("id", s.id);
        m.put("routeId", s.routeId);
        m.put("shipId", s.shipId);
        m.put("departAt", TimeUtil.toEpoch(s.departAt));
        m.put("arriveAt", TimeUtil.toEpoch(s.arriveAt));
        m.put("priceCents", s.priceCents);
        m.put("status", s.status);
        return m;
    }

    private static Map<String, Object> orderRow(TicketOrder o) {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("id", o.id);
        m.put("orderNo", o.orderNo);
        m.put("userId", o.userId);
        m.put("sellerId", o.sellerId);
        m.put("scheduleId", o.scheduleId);
        m.put("totalCents", o.totalCents);
        m.put("status", o.status);
        m.put("createdAt", TimeUtil.toEpoch(o.createdAt));
        m.put("paidAt", TimeUtil.toEpoch(o.paidAt));
        m.put("expireAt", TimeUtil.toEpoch(o.expireAt));
        return m;
    }

    private static Map<String, Object> ticketRow(Ticket t) {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("id", t.id);
        m.put("ticketNo", t.ticketNo);
        m.put("orderId", t.orderId);
        m.put("scheduleId", t.scheduleId);
        m.put("seatLabel", t.seatLabel);
        m.put("passengerName", t.passengerName);
        m.put("idCard", t.idCard);
        m.put("phone", t.phone);
        m.put("priceCents", t.priceCents);
        m.put("status", t.status);
        m.put("checkedAt", TimeUtil.toEpoch(t.checkedAt));
        m.put("checkerId", t.checkerId);
        return m;
    }

    private static Map<String, Object> logRow(OpLog l) {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("id", l.id);
        m.put("type", l.type);
        m.put("orderId", l.orderId);
        m.put("amountCents", l.amountCents);
        m.put("reason", l.reason);
        m.put("operatorId", l.operatorId);
        m.put("createdAt", TimeUtil.toEpoch(l.createdAt));
        return m;
    }

    private static Long toLong(Object v) {
        if (v == null) {
            return null;
        }
        if (v instanceof Number n) {
            return n.longValue();
        }
        return Long.valueOf(v.toString());
    }

    private static Long toEpoch(Object v) {
        if (v instanceof LocalDateTime t) {
            return TimeUtil.toEpoch(t);
        }
        return null;
    }
}
