package vn.jinflow.backend.workflow;

import java.util.List;

/** What one request goes through: the steps in order, and who is told along the way. */
public record Route(List<RouteStep> steps, List<Inform> informs) {
    /** {@code people} may read the request once {@code after} steps are approved. Zero is when it is sent. */
    public record Inform(int after, List<RouteStep.Approver> people) {}

    public static Route of(List<RouteStep> steps) {
        return new Route(steps, List.of());
    }
}
