package com.ferry.service;

import com.ferry.common.BusinessException;
import com.ferry.common.CurrentUser;
import com.ferry.common.PasswordUtil;
import com.ferry.common.TimeUtil;
import com.ferry.common.ValidationUtil;
import com.ferry.dto.Dtos.LoginRequest;
import com.ferry.dto.Dtos.PasswordRequest;
import com.ferry.dto.Dtos.ProfileRequest;
import com.ferry.dto.Dtos.RegisterRequest;
import com.ferry.entity.Route;
import com.ferry.entity.Schedule;
import com.ferry.entity.Ship;
import com.ferry.entity.ShipSeat;
import com.ferry.entity.SysUser;
import com.ferry.entity.UserSession;
import com.ferry.mapper.RouteMapper;
import com.ferry.mapper.ScheduleMapper;
import com.ferry.mapper.ScheduleSeatMapper;
import com.ferry.mapper.ShipMapper;
import com.ferry.mapper.ShipSeatMapper;
import com.ferry.mapper.UserMapper;
import com.ferry.mapper.SessionMapper;
import org.springframework.stereotype.Service;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.TransactionDefinition;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionTemplate;

import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;

/** 登录 / 注册 / bootstrap / 个人中心。 */
@Service
public class AuthService {
    private static final int MAX_FAILS = 5;
    private static final int LOCK_MINUTES = 10;
    private static final int SESSION_DAYS = 7;

    /** 每日 8 班计划（与旧版 seed.js DAY_PLAN 一致）：时刻 / 航线下标 / 船舶下标 / 票价（分）。 */
    private static final String[][] DAY_PLAN = {
            {"08:00", "0", "0", "8000"},
            {"09:00", "2", "2", "5000"},
            {"10:30", "0", "1", "10000"},
            {"11:00", "3", "3", "5000"},
            {"14:00", "1", "0", "8000"},
            {"15:30", "2", "2", "5000"},
            {"16:30", "0", "1", "10000"},
            {"17:30", "1", "0", "8000"},
    };

    private final UserMapper userMapper;
    private final SessionMapper sessionMapper;
    private final RouteMapper routeMapper;
    private final ShipMapper shipMapper;
    private final ScheduleMapper scheduleMapper;
    private final ShipSeatMapper shipSeatMapper;
    private final ScheduleSeatMapper scheduleSeatMapper;
    private final TransactionTemplate txTemplate;

    public AuthService(UserMapper userMapper, SessionMapper sessionMapper, RouteMapper routeMapper,
                       ShipMapper shipMapper, ScheduleMapper scheduleMapper,
                       ShipSeatMapper shipSeatMapper, ScheduleSeatMapper scheduleSeatMapper,
                       PlatformTransactionManager txManager) {
        this.userMapper = userMapper;
        this.sessionMapper = sessionMapper;
        this.routeMapper = routeMapper;
        this.shipMapper = shipMapper;
        this.scheduleMapper = scheduleMapper;
        this.shipSeatMapper = shipSeatMapper;
        this.scheduleSeatMapper = scheduleSeatMapper;
        this.txTemplate = new TransactionTemplate(txManager);
        // 失败计数必须独立于外层事务提交（外层抛异常会回滚），故用 REQUIRES_NEW。
        this.txTemplate.setPropagationBehavior(TransactionDefinition.PROPAGATION_REQUIRES_NEW);
    }

    /** 对外公开的用户形状（与旧版 JS pubUser 一致，createdAt 为 epoch 毫秒）。 */
    public static Map<String, Object> pubUser(SysUser u) {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("id", u.id);
        m.put("username", u.username);
        m.put("name", u.name);
        m.put("phone", u.phone);
        m.put("idCard", u.idCard);
        m.put("role", u.role);
        m.put("status", u.status);
        m.put("createdAt", TimeUtil.toEpoch(u.createdAt));
        return m;
    }

    private String issueSession(Long userId) {
        String token = UUID.randomUUID().toString().replace("-", "")
                + UUID.randomUUID().toString().replace("-", "");
        LocalDateTime now = TimeUtil.now();
        UserSession session = new UserSession();
        session.token = token;
        session.userId = userId;
        session.createdAt = now;
        session.expiresAt = now.plusDays(SESSION_DAYS);
        sessionMapper.insert(session);
        return token;
    }

    private Map<String, Object> loginResult(SysUser user, String token) {
        Map<String, Object> result = new LinkedHashMap<>();
        result.put("user", pubUser(user));
        result.put("token", token);
        return result;
    }

    @Transactional
    public Map<String, Object> login(LoginRequest req) {
        SysUser user = userMapper.findByUsername(req.username());
        if (user == null) {
            throw new BusinessException("用户名或密码错误");
        }
        LocalDateTime now = TimeUtil.now();
        if (user.lockedUntil != null && user.lockedUntil.isAfter(now)) {
            long minutes = (long) Math.ceil(
                    (double) java.time.Duration.between(now, user.lockedUntil).toMillis() / 60000);
            throw new BusinessException("账号已锁定，请 " + minutes + " 分钟后再试");
        }
        if (!PasswordUtil.verify(user.salt, req.password(), user.passwordHash)) {
            int fails = (user.failCount == null ? 0 : user.failCount) + 1;
            LocalDateTime lockedUntil = fails >= MAX_FAILS ? now.plusMinutes(LOCK_MINUTES) : null;
            final int failCount = fails;
            final LocalDateTime lockUntil = lockedUntil;
            // 失败计数必须在独立事务中提交：本方法抛 BusinessException 会触发外层事务回滚，
            // 若在同一个事务里写 fail_count，回滚后计数丢失，锁定永远不生效。
            txTemplate.executeWithoutResult(status -> userMapper.updateFail(user.id, failCount, lockUntil));
            if (fails >= MAX_FAILS) {
                throw new BusinessException("密码错误次数过多，账号已锁定 10 分钟");
            }
            throw new BusinessException("用户名或密码错误");
        }
        if ("disabled".equals(user.status)) {
            throw new BusinessException("账号已被禁用，请联系管理员");
        }
        userMapper.clearFail(user.id);
        return loginResult(user, issueSession(user.id));
    }

    @Transactional
    public Map<String, Object> register(RegisterRequest req) {
        ValidationUtil.requirePhone(req.phone());
        ValidationUtil.requireIdCard(req.idCard());
        if (userMapper.countByUsername(req.username(), null) > 0) {
            throw new BusinessException("用户名已被占用");
        }
        SysUser user = new SysUser();
        user.username = req.username();
        user.salt = PasswordUtil.randomSalt();
        user.passwordHash = PasswordUtil.sha256Hex(user.salt, req.password());
        user.name = req.name();
        user.phone = req.phone();
        user.idCard = req.idCard();
        user.role = "passenger";
        user.status = "active";
        user.failCount = 0;
        user.lockedUntil = null;
        userMapper.insert(user);
        return loginResult(user, issueSession(user.id));
    }

    /**
     * 仅保证未来有可售班次：如无 departAt > now+2h 且 status=selling 的班次，
     * 按每日 8 班计划补未来 7 天，跳过船舶时间冲突，并为新班次初始化座位。
     */
    @Transactional
    public Map<String, Object> bootstrap() {
        LocalDateTime now = TimeUtil.now();
        if (scheduleMapper.countSellingFuture(now.plusHours(2)) > 0) {
            return Map.of("ok", true);
        }
        List<Route> routes = routeMapper.findAllActive();
        List<Ship> ships = shipMapper.findAllActive();
        if (routes.size() < 4 || ships.size() < 4) {
            return Map.of("ok", true);
        }
        List<Schedule> created = new ArrayList<>();
        for (int d = 1; d <= 7; d++) {
            for (String[] plan : DAY_PLAN) {
                Route route = routes.get(Integer.parseInt(plan[1]));
                Ship ship = ships.get(Integer.parseInt(plan[2]));
                String[] hm = plan[0].split(":");
                LocalDateTime depart = now.toLocalDate().plusDays(d)
                        .atTime(Integer.parseInt(hm[0]), Integer.parseInt(hm[1]));
                LocalDateTime arrive = depart.plusMinutes(route.durationMin);
                boolean conflict = !scheduleMapper.findConflicting(ship.id, depart, arrive, null).isEmpty()
                        || created.stream().anyMatch(s -> s.shipId.equals(ship.id)
                        && depart.isBefore(s.arriveAt) && arrive.isAfter(s.departAt));
                if (conflict) {
                    continue;
                }
                Schedule schedule = new Schedule();
                schedule.routeId = route.id;
                schedule.shipId = ship.id;
                schedule.departAt = depart;
                schedule.arriveAt = arrive;
                schedule.priceCents = Integer.parseInt(plan[3]);
                schedule.status = "selling";
                scheduleMapper.insert(schedule);
                List<ShipSeat> seats = shipSeatMapper.findByShipId(ship.id);
                if (!seats.isEmpty()) {
                    scheduleSeatMapper.insertBatch(schedule.id, seats);
                }
                created.add(schedule);
            }
        }
        return Map.of("ok", true);
    }

    @Transactional
    public Map<String, Object> updateProfile(ProfileRequest req) {
        SysUser me = CurrentUser.require();
        ValidationUtil.requirePhone(req.phone());
        userMapper.updateProfile(me.id, req.name(), req.phone());
        return Map.of("ok", true);
    }

    @Transactional
    public Map<String, Object> changePassword(PasswordRequest req) {
        SysUser me = CurrentUser.require();
        SysUser fresh = userMapper.findById(me.id);
        if (!PasswordUtil.verify(fresh.salt, req.oldPassword(), fresh.passwordHash)) {
            throw new BusinessException("原密码错误");
        }
        if (req.newPassword() == null || req.newPassword().length() < 6) {
            throw new BusinessException("密码至少 6 位");
        }
        String salt = PasswordUtil.randomSalt();
        userMapper.updatePassword(me.id, PasswordUtil.sha256Hex(salt, req.newPassword()), salt);
        return Map.of("ok", true);
    }
}
