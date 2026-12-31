package vn.jinflow.backend.organization;

import java.util.UUID;

import com.fasterxml.jackson.annotation.JsonCreator;
import com.fasterxml.jackson.annotation.JsonValue;

/** The built-in leave request, or the ID of a type the workspace configured itself. */
public record RequestType(@JsonValue String code) {
    public static final RequestType LEAVE = new RequestType("LEAVE");

    @JsonCreator(mode = JsonCreator.Mode.DELEGATING)
    public RequestType {
        if (!"LEAVE".equals(code)) {
            code = UUID.fromString(code).toString();
        }
    }

    public static RequestType create() {
        return new RequestType(UUID.randomUUID().toString());
    }

    public String name() {
        return code;
    }

    @Override
    public String toString() {
        return code;
    }
}
