package vn.jinflow.backend.shared;

import org.springframework.http.HttpStatus;

/** Expected failure with a stable public code. The message never reaches the client. */
public class DomainException extends RuntimeException {
    private final HttpStatus status;
    private final String code;

    public DomainException(HttpStatus status, String code) {
        super(code);
        this.status = status;
        this.code = code;
    }

    public static DomainException notFound() {
        return new DomainException(HttpStatus.NOT_FOUND, "NOT_FOUND");
    }

    public static DomainException forbidden() {
        return new DomainException(HttpStatus.FORBIDDEN, "FORBIDDEN");
    }

    public static DomainException conflict(String code) {
        return new DomainException(HttpStatus.CONFLICT, code);
    }

    public HttpStatus status() {
        return status;
    }

    public String code() {
        return code;
    }
}
