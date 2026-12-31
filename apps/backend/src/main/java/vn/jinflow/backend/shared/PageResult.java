package vn.jinflow.backend.shared;

import java.util.List;

public record PageResult<T>(List<T> items, int page, int pageSize, long total) {
    public static final int SIZE = 50;

    public static <T> PageResult<T> of(List<T> items, int page, long total) {
        return new PageResult<>(items, page, SIZE, total);
    }

    public static long offset(int page) {
        return (page - 1L) * SIZE;
    }
}
