package com.ferry.controller;

import com.ferry.dto.Dtos.CheckinRequest;
import com.ferry.service.TicketService;
import jakarta.validation.Valid;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.util.Map;

@RestController
@RequestMapping("/api")
public class TicketController {
    private final TicketService ticketService;

    public TicketController(TicketService ticketService) {
        this.ticketService = ticketService;
    }

    @GetMapping("/tickets/lookup")
    public Map<String, Object> lookup(@RequestParam(required = false) String code,
                                      @RequestParam(required = false) Long scheduleId) {
        return ticketService.lookup(code, scheduleId);
    }

    @PostMapping("/checkins")
    public Map<String, Object> checkin(@Valid @RequestBody CheckinRequest req) {
        return ticketService.checkin(req.ticketId(), req.scheduleId());
    }
}
