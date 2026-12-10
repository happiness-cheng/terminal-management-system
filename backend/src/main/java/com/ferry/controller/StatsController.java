package com.ferry.controller;

import com.ferry.service.StatsService;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.util.Map;

@RestController
@RequestMapping("/api/stats")
public class StatsController {
    private final StatsService statsService;

    public StatsController(StatsService statsService) {
        this.statsService = statsService;
    }

    @GetMapping("/overview")
    public Map<String, Object> overview() {
        return statsService.overview();
    }

    @GetMapping("/sales")
    public Map<String, Object> sales(@RequestParam(required = false) String from,
                                     @RequestParam(required = false) String to) {
        return statsService.sales(from, to);
    }

    @GetMapping("/occupancy")
    public Map<String, Object> occupancy() {
        return statsService.occupancy();
    }

    @GetMapping("/income")
    public Map<String, Object> income(@RequestParam(required = false) String from,
                                      @RequestParam(required = false) String to) {
        return statsService.income(from, to);
    }

    @GetMapping("/seller")
    public Map<String, Object> seller() {
        return statsService.seller();
    }
}
