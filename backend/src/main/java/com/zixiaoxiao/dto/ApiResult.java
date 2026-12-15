package com.zixiaoxiao.dto;

public record ApiResult<T>(int code, String msg, T data) {
    public static <T> ApiResult<T> ok(T data) { return new ApiResult<>(0, "ok", data); }
    public static <T> ApiResult<T> fail(String msg) { return new ApiResult<>(1, msg, null); }
}
