package com.ferry.controller;

import com.ferry.dto.Dtos.BatchScheduleRequest;
import com.ferry.dto.Dtos.ScheduleRequest;
import com.ferry.service.ScheduleService;
import jakarta.validation.Valid;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.util.Map;

@RestController
@RequestMapping("/api/schedules")
public class ScheduleController {
    private final ScheduleService scheduleService;

    public ScheduleController(ScheduleService scheduleService) {
        this.scheduleService = scheduleService;
    }

    @GetMapping
    public Map<String, Object> list(@RequestParam(defaultValue = "1") int page,
                                    @RequestParam(defaultValue = "12") int size,
                                    @RequestParam(required = false) Long routeId,
                                    @RequestParam(required = false) Long shipId,
                                    @RequestParam(required = false) String date) {
        return scheduleService.listPage(page, size, routeId, shipId, date);
    }

    @PostMapping
    public Map<String, Object> save(@Valid @RequestBody ScheduleRequest req) {
        return scheduleService.saveSchedule(req);
    }

    @PostMapping("/batch")
    public Map<String, Object> batch(@Valid @RequestBody BatchScheduleRequest req) {
        return scheduleService.batchSchedules(req);
    }

    @PostMapping("/{id}/publish")
    public Map<String, Object> publish(@PathVariable Long id) {
        return scheduleService.publishSchedule(id);
    }

    @PostMapping("/{id}/cancel")
    public Map<String, Object> cancel(@PathVariable Long id) {
        return scheduleService.cancelSchedule(id);
    }

    @DeleteMapping("/{id}")
    public Map<String, Object> delete(@PathVariable Long id) {
        return scheduleService.deleteSchedule(id);
    }
}
