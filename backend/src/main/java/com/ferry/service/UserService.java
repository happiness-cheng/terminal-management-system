package com.ferry.service;

import com.ferry.common.BusinessException;
import com.ferry.common.CurrentUser;
import com.ferry.common.PasswordUtil;
import com.ferry.common.ValidationUtil;
import com.ferry.dto.Dtos.UserRequest;
import com.ferry.entity.SysUser;
import com.ferry.mapper.UserMapper;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.Map;

/** 管理员用户管理：新建 / 编辑 / 禁用启用。 */
@Service
public class UserService {
    private final UserMapper userMapper;

    public UserService(UserMapper userMapper) {
        this.userMapper = userMapper;
    }

    @Transactional
    public Map<String, Object> saveUser(UserRequest req) {
        CurrentUser.requireRole("admin");
        ValidationUtil.requirePhone(req.phone());
        ValidationUtil.requireIdCard(req.idCard());
        if (!"admin".equals(req.role()) && !"seller".equals(req.role()) && !"passenger".equals(req.role())) {
            throw new BusinessException("角色不正确");
        }
        if (userMapper.countByUsername(req.username(), req.id()) > 0) {
            throw new BusinessException("用户名已被占用");
        }
        if (req.id() != null) {
            SysUser user = userMapper.findById(req.id());
            if (user == null) {
                throw new BusinessException("用户不存在");
            }
            user.username = req.username();
            user.name = req.name();
            user.phone = req.phone();
            user.idCard = req.idCard();
            user.role = req.role();
            userMapper.updateBasic(user);
            if (req.password() != null && !req.password().isEmpty()) {
                if (req.password().length() < 6) {
                    throw new BusinessException("密码至少 6 位");
                }
                String salt = PasswordUtil.randomSalt();
                userMapper.updatePassword(user.id, PasswordUtil.sha256Hex(salt, req.password()), salt);
            }
        } else {
            if (req.password() == null || req.password().length() < 6) {
                throw new BusinessException("密码至少 6 位");
            }
            SysUser user = new SysUser();
            user.username = req.username();
            user.salt = PasswordUtil.randomSalt();
            user.passwordHash = PasswordUtil.sha256Hex(user.salt, req.password());
            user.name = req.name();
            user.phone = req.phone();
            user.idCard = req.idCard();
            user.role = req.role();
            user.status = "active";
            user.failCount = 0;
            user.lockedUntil = null;
            userMapper.insert(user);
        }
        return Map.of("ok", true);
    }

    @Transactional
    public Map<String, Object> setUserStatus(Long id, String status) {
        SysUser me = CurrentUser.require();
        CurrentUser.requireRole("admin");
        if (id.equals(me.id)) {
            throw new BusinessException("不能禁用自己的账号");
        }
        if (!"active".equals(status) && !"disabled".equals(status)) {
            throw new BusinessException("状态不正确");
        }
        SysUser user = userMapper.findById(id);
        if (user == null) {
            throw new BusinessException("用户不存在");
        }
        userMapper.updateStatus(id, status);
        return Map.of("ok", true);
    }
}
