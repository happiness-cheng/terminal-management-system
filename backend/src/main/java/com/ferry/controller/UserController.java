package com.ferry.controller;

import com.ferry.dto.Dtos.PasswordRequest;
import com.ferry.dto.Dtos.ProfileRequest;
import com.ferry.dto.Dtos.UserRequest;
import com.ferry.dto.Dtos.UserStatusRequest;
import com.ferry.service.AuthService;
import com.ferry.service.UserService;
import jakarta.validation.Valid;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.Map;

/** 个人中心（POST /api/profile、POST /api/password）与用户管理（admin）。 */
@RestController
@RequestMapping("/api")
public class UserController {
    private final AuthService authService;
    private final UserService userService;

    public UserController(AuthService authService, UserService userService) {
        this.authService = authService;
        this.userService = userService;
    }

    @PostMapping("/profile")
    public Map<String, Object> profile(@Valid @RequestBody ProfileRequest req) {
        return authService.updateProfile(req);
    }

    @PostMapping("/password")
    public Map<String, Object> password(@Valid @RequestBody PasswordRequest req) {
        return authService.changePassword(req);
    }

    @PostMapping("/users")
    public Map<String, Object> saveUser(@Valid @RequestBody UserRequest req) {
        return userService.saveUser(req);
    }

    @PostMapping("/users/{id}/status")
    public Map<String, Object> setUserStatus(@PathVariable Long id,
                                             @Valid @RequestBody UserStatusRequest req) {
        return userService.setUserStatus(id, req.status());
    }
}
