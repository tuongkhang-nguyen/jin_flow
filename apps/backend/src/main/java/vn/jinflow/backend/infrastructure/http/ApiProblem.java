package vn.jinflow.backend.infrastructure.http;

import jakarta.servlet.http.HttpServletRequest;
import org.springframework.http.HttpStatus;
import org.springframework.http.ProblemDetail;

final class ApiProblem {
    private ApiProblem() {}

    static ProblemDetail create(HttpStatus status, HttpServletRequest request) {
        return create(status, status.name(), request);
    }

    static ProblemDetail create(HttpStatus status, String code, HttpServletRequest request) {
        var problem = ProblemDetail.forStatus(status);
        problem.setProperty("code", code);
        if (request.getAttribute(CorrelationFilter.ATTRIBUTE) instanceof String id) {
            problem.setProperty("correlationId", id);
        }
        return problem;
    }
}
