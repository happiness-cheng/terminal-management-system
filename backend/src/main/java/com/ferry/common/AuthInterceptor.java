package com.ferry.common;

import com.ferry.entity.SysUser;
import com.ferry.entity.UserSession;
import com.ferry.mapper.SessionMapper;
import com.ferry.mapper.UserMapper;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.stereotype.Component;
import org.springframework.web.servlet.HandlerInterceptor;

import java.time.LocalDateTime;

/**
 * token 校验：请求头 X-Token。/api/auth/**（登录/注册/bootstrap）放行，其余一律校验。
 * token 不存在、过期、用户不存在或被禁用 -> 401 {message:"登录状态已失效，请重新登录"}。
 */
@Component
public class AuthInterceptor implements HandlerInterceptor {
    private final SessionMapper sessionMapper;
    private final UserMapper userMapper;

    public AuthInterceptor(SessionMapper sessionMapper, UserMapper userMapper) {
        this.sessionMapper = sessionMapper;
        this.userMapper = userMapper;
    }

    @Override
    public boolean preHandle(HttpServletRequest request, HttpServletResponse response, Object handler) {
        String path = request.getRequestURI();
        if (path.startsWith("/api/auth/")) {
            return true;
        }
        String token = request.getHeader("X-Token");
        if (token == null || token.isBlank()) {
            throw new UnauthorizedException();
        }
        UserSession session = sessionMapper.findByToken(token);
        if (session == null || session.expiresAt == null
                || session.expiresAt.isBefore(LocalDateTime.now(TimeUtil.ZONE))) {
            throw new UnauthorizedException();
        }
        SysUser user = userMapper.findById(session.userId);
        if (user == null || "disabled".equals(user.status)) {
            throw new UnauthorizedException();
        }
        CurrentUser.set(user);
        return true;
    }

    @Override
    public void afterCompletion(HttpServletRequest request, HttpServletResponse response,
                                Object handler, Exception ex) {
        CurrentUser.clear();
    }
}
