package vn.jinflow.backend.jinzai;

import java.time.LocalDate;
import java.util.HashSet;
import java.util.List;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

/** Types of leave and the holidays of the company. Changes apply at once. */
public record LeaveCatalog(@NotEmpty @Size(max = 20) List<@NotNull @Valid Type> types,
        @NotNull @Size(max = 300) List<@NotNull @Valid Holiday> holidays) {
    /** The only type that has a balance. It cannot be archived. */
    static final String ANNUAL = "ANNUAL";

    static final LeaveCatalog DEFAULT = new LeaveCatalog(
            List.of(new Type(ANNUAL, "Phép năm", false), new Type("UNPAID", "Nghỉ không lương", false),
                    new Type("OTHER", "Nghỉ chế độ khác", false)), List.of());

    public record Type(@NotBlank @Size(max = 40) String code, @NotBlank @Size(max = 100) String name,
            boolean archived) {}

    public record Holiday(@NotNull LocalDate date, @NotBlank @Size(max = 100) String name) {}

    /** Rules that annotations cannot express. */
    boolean consistent() {
        var codes = new HashSet<String>();
        var names = new HashSet<String>();
        for (var type : types) {
            if (!codes.add(type.code()) || !type.archived() && !names.add(type.name().strip().toLowerCase())) {
                return false;
            }
        }
        return offers(ANNUAL) && holidays.stream().map(Holiday::date).distinct().count() == holidays.size();
    }

    boolean offers(String code) {
        return types.stream().anyMatch(type -> type.code().equals(code) && !type.archived());
    }

    String name(String code) {
        return types.stream().filter(type -> type.code().equals(code)).map(Type::name).findFirst().orElse(null);
    }
}
