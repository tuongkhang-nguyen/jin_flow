export const technicalPaths = {
    status: "/api/status",
    liveness: "/actuator/health/liveness",
    readiness: "/actuator/health/readiness",
} as const;
