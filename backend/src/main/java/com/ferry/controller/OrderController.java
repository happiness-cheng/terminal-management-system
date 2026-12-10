package com.ferry.controller;

import com.ferry.dto.Dtos.ChangeRequest;
import com.ferry.dto.Dtos.CreateOrderRequest;
import com.ferry.dto.Dtos.RefundRequest;
import com.ferry.service.OrderService;
import jakarta.validation.Valid;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.util.Map;

@RestController
@RequestMapping("/api/orders")
public class OrderController {
    private final OrderService orderService;

    public OrderController(OrderService orderService) {
        this.orderService = orderService;
    }

    @GetMapping
    public Map<String, Object> list(@RequestParam(defaultValue = "1") int page,
                                    @RequestParam(defaultValue = "12") int size,
                                    @RequestParam(required = false) String status,
                                    @RequestParam(required = false) String keyword,
                                    @RequestParam(required = false) String date) {
        return orderService.listPage(page, size, status, keyword, date);
    }

    @PostMapping
    public Map<String, Object> create(@Valid @RequestBody CreateOrderRequest req) {
        return orderService.createOrder(req);
    }

    @PostMapping("/{id}/pay")
    public Map<String, Object> pay(@PathVariable Long id) {
        return orderService.payOrder(id);
    }

    @PostMapping("/{id}/cancel")
    public Map<String, Object> cancel(@PathVariable Long id) {
        return orderService.cancelOrder(id);
    }

    @PostMapping("/{id}/refund")
    public Map<String, Object> refund(@PathVariable Long id,
                                      @RequestBody(required = false) RefundRequest req) {
        return orderService.refundOrder(id, req);
    }

    @PostMapping("/{id}/change")
    public Map<String, Object> change(@PathVariable Long id,
                                      @Valid @RequestBody ChangeRequest req) {
        return orderService.changeOrder(id, req);
    }
}
