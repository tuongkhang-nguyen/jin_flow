package vn.jinflow.backend.infrastructure.http;

import static org.assertj.core.api.Assertions.assertThat;

import org.junit.jupiter.api.Test;
import org.springframework.http.HttpStatus;
import org.springframework.http.ProblemDetail;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.web.context.request.ServletWebRequest;

class ApiExceptionHandlerTest {
    @Test
    void unexpectedErrorContainsOnlyPublicMetadata() {
        var request = new MockHttpServletRequest();
        request.setAttribute(CorrelationFilter.ATTRIBUTE, "test-correlation");
        var handler = new ApiExceptionHandler();
        var response = handler.handleUnexpected(new IllegalStateException("synthetic sensitive detail"),
                new ServletWebRequest(request));

        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.INTERNAL_SERVER_ERROR);
        assertThat(response.getBody()).isInstanceOfSatisfying(ProblemDetail.class, problem -> {
            assertThat(problem.getDetail()).isNull();
            assertThat(problem.getProperties()).containsEntry("code", "INTERNAL_SERVER_ERROR")
                    .containsEntry("correlationId", "test-correlation");
            assertThat(problem.toString()).doesNotContain("synthetic sensitive detail");
        });
    }
}
