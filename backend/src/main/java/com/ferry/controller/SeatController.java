package com.ferry.controller;

import com.ferry.dto.Dtos.SeatHoldRequest;
import com.ferry.service.OrderService;
import jakarta.validation.Valid;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.Map;

@RestController
@RequestMapping("/api/seats")
public class SeatController {
    private final OrderService orderService;

    public SeatController(OrderService orderService) {
        this.orderService = orderService;
    }

    @PostMapping("/hold")
    public Map<String, Object> hold(@Valid @RequestBody SeatHoldRequest req) {
        return orderService.holdSeats(req);
    }
}
