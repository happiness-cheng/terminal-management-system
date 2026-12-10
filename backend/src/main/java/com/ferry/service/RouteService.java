package com.ferry.service;

import com.ferry.common.BusinessException;
import com.ferry.common.CurrentUser;
import com.ferry.common.TimeUtil;
import com.ferry.dto.Dtos.RouteRequest;
import com.ferry.entity.Route;
import com.ferry.mapper.RouteMapper;
import com.ferry.mapper.ScheduleMapper;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/** 航线管理（admin）。 */
@Service
public class RouteService {
    private final RouteMapper routeMapper;
    private final ScheduleMapper scheduleMapper;

    public RouteService(RouteMapper routeMapper, ScheduleMapper scheduleMapper) {
        this.routeMapper = routeMapper;
        this.scheduleMapper = scheduleMapper;
    }

    @Transactional
    public Map<String, Object> saveRoute(RouteRequest req) {
        CurrentUser.requireRole("admin");
        if (req.fromPort().equals(req.toPort())) {
            throw new BusinessException("出发港口与到达港口不能相同");
        }
        if (routeMapper.findDuplicate(req.fromPort(), req.toPort(), req.name(), req.id()) != null) {
            throw new BusinessException("航线已存在");
        }
        if (req.id() != null) {
            Route route = routeMapper.findById(req.id());
            if (route == null || (route.isDeleted != null && route.isDeleted == 1)) {
                throw new BusinessException("航线不存在");
            }
            route.name = req.name();
            route.fromPort = req.fromPort();
            route.toPort = req.toPort();
            route.durationMin = req.durationMin();
            route.description = req.description() == null ? "" : req.description();
            routeMapper.update(route);
        } else {
            Route route = new Route();
            route.name = req.name();
            route.fromPort = req.fromPort();
            route.toPort = req.toPort();
            route.durationMin = req.durationMin();
            route.description = req.description() == null ? "" : req.description();
            routeMapper.insert(route);
        }
        return Map.of("ok", true);
    }

    @Transactional
    public Map<String, Object> deleteRoute(Long id) {
        CurrentUser.requireRole("admin");
        Route route = routeMapper.findById(id);
        if (route == null || (route.isDeleted != null && route.isDeleted == 1)) {
            throw new BusinessException("航线不存在");
        }
        if (scheduleMapper.countUnfinishedByRoute(id, TimeUtil.now()) > 0) {
            throw new BusinessException("该航线下有未完成班次，不能删除");
        }
        routeMapper.softDelete(id);
        return Map.of("ok", true);
    }

    /** 分页：GET /api/routes?page=&size=&keyword=，返回 {total, page, size, rows}。 */
    public Map<String, Object> listPage(int page, int size, String keyword) {
        int offset = Math.max(0, (page - 1) * size);
        List<Route> rows = routeMapper.listPage(keyword, offset, size);
        int total = routeMapper.countPage(keyword);
        Map<String, Object> result = new LinkedHashMap<>();
        result.put("total", total);
        result.put("page", page);
        result.put("size", size);
        result.put("rows", rows);
        return result;
    }
}
