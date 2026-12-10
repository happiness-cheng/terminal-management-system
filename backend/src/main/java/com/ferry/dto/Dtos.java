package com.ferry.dto;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;

import java.util.List;

/** 请求 DTO（record，Jackson 按 camelCase 映射；业务校验在 Service 里抛 BusinessException）。 */
public final class Dtos {
    private Dtos() {
    }

    public record LoginRequest(
            @NotBlank(message = "用户名不能为空") String username,
            @NotBlank(message = "密码不能为空") String password) {
    }

    public record RegisterRequest(
            @NotBlank(message = "用户名不能为空") String username,
            @NotBlank(message = "密码不能为空") String password,
            @NotBlank(message = "姓名不能为空") String name,
            @NotBlank(message = "手机号不能为空") String phone,
            @NotBlank(message = "身份证号不能为空") String idCard) {
    }

    public record ProfileRequest(
            @NotBlank(message = "姓名不能为空") String name,
            @NotBlank(message = "手机号不能为空") String phone) {
    }

    public record PasswordRequest(
            @NotBlank(message = "原密码不能为空") String oldPassword,
            @NotBlank(message = "新密码不能为空") String newPassword) {
    }

    public record UserRequest(
            Long id,
            @NotBlank(message = "用户名不能为空") String username,
            String password,
            @NotBlank(message = "姓名不能为空") String name,
            @NotBlank(message = "手机号不能为空") String phone,
            @NotBlank(message = "身份证号不能为空") String idCard,
            @NotBlank(message = "角色不能为空") String role) {
    }

    public record UserStatusRequest(
            @NotBlank(message = "状态不能为空") String status) {
    }

    public record RouteRequest(
            Long id,
            @NotBlank(message = "航线名称不能为空") String name,
            @NotBlank(message = "出发港口不能为空") String fromPort,
            @NotBlank(message = "到达港口不能为空") String toPort,
            @NotNull(message = "航行时长不能为空") Integer durationMin,
            String description) {
    }

    public record ShipRequest(
            Long id,
            @NotBlank(message = "船舶名称不能为空") String name,
            @NotNull(message = "座位数不能为空") Integer seatCount,
            @NotBlank(message = "船舶类型不能为空") String type,
            String description) {
    }

    public record ScheduleRequest(
            Long id,
            @NotNull(message = "航线不能为空") Long routeId,
            @NotNull(message = "船舶不能为空") Long shipId,
            @NotNull(message = "发船时间不能为空") Long departAt,
            Long arriveAt,
            @NotNull(message = "票价不能为空") Integer priceCents,
            String status) {
    }

    public record BatchScheduleRequest(
            @NotNull(message = "航线不能为空") Long routeId,
            @NotNull(message = "船舶不能为空") Long shipId,
            @NotBlank(message = "开始日期不能为空") String startDate,
            @NotBlank(message = "结束日期不能为空") String endDate,
            @NotEmpty(message = "发船时刻不能为空") List<String> times,
            @NotNull(message = "票价不能为空") Integer priceCents,
            Integer tzOffsetMinutes) {
    }

    public record SeatHoldRequest(
            @NotNull(message = "班次不能为空") Long scheduleId,
            @NotEmpty(message = "座位不能为空") List<String> seats) {
    }

    public record PassengerDto(
            @NotBlank(message = "乘客姓名不能为空") String name,
            @NotBlank(message = "乘客身份证号不能为空") String idCard,
            @NotBlank(message = "乘客手机号不能为空") String phone) {
    }

    public record CreateOrderRequest(
            @NotNull(message = "班次不能为空") Long scheduleId,
            @NotEmpty(message = "座位不能为空") List<String> seats,
            @NotEmpty(message = "乘客信息不能为空") @Valid List<PassengerDto> passengers,
            Boolean payNow) {
    }

    public record RefundRequest(String reason) {
    }

    public record ChangeRequest(
            @NotNull(message = "新班次不能为空") Long newScheduleId,
            @NotEmpty(message = "座位不能为空") List<String> seats) {
    }

    public record CheckinRequest(
            @NotNull(message = "船票不能为空") Long ticketId,
            Long scheduleId) {
    }
}
