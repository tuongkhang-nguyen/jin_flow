package vn.jinflow.backend.infrastructure.http;

import java.util.Arrays;

import jakarta.servlet.http.HttpServletRequest;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.HttpStatusCode;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;
import org.springframework.web.context.request.ServletWebRequest;
import org.springframework.web.context.request.WebRequest;
import org.springframework.web.servlet.mvc.method.annotation.ResponseEntityExceptionHandler;
import vn.jinflow.backend.shared.DomainException;

@RestControllerAdvice
class ApiExceptionHandler extends ResponseEntityExceptionHandler {
    private static final Logger LOGGER = LoggerFactory.getLogger(ApiExceptionHandler.class);

    @ExceptionHandler(Exception.class)
    ResponseEntity<Object> handleUnexpected(Exception exception, ServletWebRequest request) {
        return handleExceptionInternal(exception, null, new HttpHeaders(), HttpStatus.INTERNAL_SERVER_ERROR, request);
    }

    @ExceptionHandler(DomainException.class)
    ResponseEntity<Object> handleDomain(DomainException exception, HttpServletRequest request) {
        return ResponseEntity.status(exception.status()).contentType(MediaType.APPLICATION_PROBLEM_JSON)
                .body(ApiProblem.create(exception.status(), exception.code(), request));
    }

    /** Two commands raced for the same unique value. The client reloads and decides again. */
    /** Where to look, without the message, which can carry personal data. */
    private static String origin(Exception exception) {
        return Arrays.stream(exception.getStackTrace())
                .filter(frame -> frame.getClassName().startsWith("vn.jinflow.") && frame.getLineNumber() > 0)
                .findFirst().map(StackTraceElement::toString).orElse("unknown");
    }

    @ExceptionHandler(DuplicateKeyException.class)
    ResponseEntity<Object> handleDuplicate(DuplicateKeyException exception, ServletWebRequest request) {
        return handleExceptionInternal(exception, null, new HttpHeaders(), HttpStatus.CONFLICT, request);
    }

    @Override
    protected ResponseEntity<Object> handleExceptionInternal(Exception exception, Object body, HttpHeaders headers,
            HttpStatusCode status, WebRequest request) {
        HttpServletRequest servletRequest = ((ServletWebRequest) request).getRequest();
        HttpStatus standardStatus = HttpStatus.resolve(status.value());
        if (standardStatus == null) {
            standardStatus = HttpStatus.INTERNAL_SERVER_ERROR;
        }
        if (standardStatus.is5xxServerError()) {
            LOGGER.error("Request failed with {} at {}", exception.getClass().getSimpleName(), origin(exception));
        }
        return super.handleExceptionInternal(exception, ApiProblem.create(standardStatus, servletRequest),
                headers, standardStatus, request);
    }
}
