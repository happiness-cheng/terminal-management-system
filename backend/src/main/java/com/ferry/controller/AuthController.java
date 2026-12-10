package com.ferry.controller;

import com.ferry.dto.Dtos.LoginRequest;
import com.ferry.dto.Dtos.RegisterRequest;
import com.ferry.service.AuthService;
import jakarta.validation.Valid;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.Map;

/** 认证：登录 / 注册 / bootstrap 不走 token。改资料 / 改密码在 UserController（POST /api/profile、POST /api/password）。 */
@RestController
@RequestMapping("/api/auth")
public class AuthController {
    private final AuthService authService;

    public AuthController(AuthService authService) {
        this.authService = authService;
    }

    @PostMapping("/login")
    public Map<String, Object> login(@Valid @RequestBody LoginRequest req) {
        return authService.login(req);
    }

    @PostMapping("/register")
    public Map<String, Object> register(@Valid @RequestBody RegisterRequest req) {
        return authService.register(req);
    }

    @PostMapping("/bootstrap")
    public Map<String, Object> bootstrap() {
        return authService.bootstrap();
    }
}
