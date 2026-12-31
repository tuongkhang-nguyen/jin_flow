package vn.jinflow.backend.organization;

import java.time.LocalDate;
import java.time.ZoneId;

/** One time zone for every workspace until a per-workspace setting is approved. */
public final class BusinessDate {
    public static final ZoneId ZONE = ZoneId.of("Asia/Ho_Chi_Minh");

    private BusinessDate() {}

    public static LocalDate today() {
        return LocalDate.now(ZONE);
    }
}
