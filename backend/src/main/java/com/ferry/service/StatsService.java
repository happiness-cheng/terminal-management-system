package com.ferry.service;

import com.ferry.common.BusinessException;
import com.ferry.common.CurrentUser;
import com.ferry.common.TimeUtil;
import com.ferry.entity.SysUser;
import com.ferry.mapper.StatsMapper;
import org.springframework.stereotype.Service;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.format.DateTimeFormatter;
import java.time.format.DateTimeParseException;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/** 统计：全部真实查库，SQL 聚合。售票员调用 seller 统计只返回自己。 */
@Service
public class StatsService {
    private final StatsMapper statsMapper;

    public StatsService(StatsMapper statsMapper) {
        this.statsMapper = statsMapper;
    }

    public Map<String, Object> overview() {
        // 统计报表仅管理员/售票员可见，乘客不得访问
        CurrentUser.requireRole("admin", "seller");
        LocalDateTime dayStart = TimeUtil.now().toLocalDate().atStartOfDay();
        LocalDateTime dayEnd = dayStart.plusDays(1);
        Map<String, Object> today = statsMapper.todayOverview(dayStart, dayEnd);
        Map<String, Object> result = new LinkedHashMap<>();
        result.put("date", dayStart.toLocalDate().toString());
        result.put("orderCount", today.get("orderCount"));
        result.put("paidCount", today.get("paidCount"));
        result.put("revenueCents", today.get("revenueCents"));
        result.put("sellingCount", statsMapper.sellingCount(TimeUtil.now()));
        result.put("userCount", statsMapper.userCount());
        return result;
    }

    /** from/to 支持 yyyy-MM-dd 或 epoch 毫秒；缺省为最近 30 天。 */
    private LocalDateTime[] parseRange(String from, String to) {
        LocalDateTime fromTime = null;
        LocalDateTime toTime = null;
        if (from != null && !from.isBlank()) {
            fromTime = parseDateTime(from);
        }
        if (to != null && !to.isBlank()) {
            toTime = parseDateTime(to);
        }
        if (fromTime == null && toTime == null) {
            toTime = TimeUtil.now().toLocalDate().plusDays(1).atStartOfDay();
            fromTime = toTime.minusDays(30);
        }
        return new LocalDateTime[]{fromTime, toTime};
    }

    private LocalDateTime parseDateTime(String value) {
        try {
            return LocalDate.parse(value, DateTimeFormatter.ISO_LOCAL_DATE).atStartOfDay();
        } catch (DateTimeParseException e) {
            try {
                return TimeUtil.fromEpoch(Long.parseLong(value));
            } catch (NumberFormatException ex) {
                throw new BusinessException("日期不正确");
            }
        }
    }

    public Map<String, Object> sales(String from, String to) {
        CurrentUser.requireRole("admin", "seller");
        LocalDateTime[] range = parseRange(from, to);
        List<Map<String, Object>> rows = statsMapper.salesDaily(range[0], range[1]);
        return Map.of("rows", rows);
    }

    public Map<String, Object> occupancy() {
        CurrentUser.requireRole("admin", "seller");
        List<Map<String, Object>> rows = statsMapper.occupancy();
        for (Map<String, Object> row : rows) {
            Object v = row.get("departAt");
            if (v instanceof LocalDateTime t) {
                row.put("departAt", TimeUtil.toEpoch(t));
            }
        }
        return Map.of("rows", rows);
    }

    public Map<String, Object> income(String from, String to) {
        CurrentUser.requireRole("admin", "seller");
        LocalDateTime[] range = parseRange(from, to);
        List<Map<String, Object>> rows = statsMapper.incomeDaily(range[0], range[1]);
        return Map.of("rows", rows);
    }

    public Map<String, Object> seller() {
        SysUser me = CurrentUser.require();
        CurrentUser.requireRole("admin", "seller");
        Long sellerId = "seller".equals(me.role) ? me.id : null;
        List<Map<String, Object>> rows = statsMapper.sellerStats(sellerId);
        return Map.of("rows", rows);
    }
}
