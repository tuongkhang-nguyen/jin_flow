import { getJson, type ApiResult } from "@/lib/api";
import { technicalPaths } from "./endpoints";

export type Status =
    "checking" | "ready" | "unready" | "disconnected" | "unknown";

export type SystemStatus = {
    status: Status;
    backend: "checking" | "connected" | "unavailable" | "uncertain";
    correlationId?: string;
};

function healthStatus(result: ApiResult) {
    if (
        result.kind !== "response" ||
        !result.body ||
        typeof result.body !== "object"
    )
        return;
    if ("status" in result.body) return result.body.status;
}

function isUp(result: ApiResult) {
    return (
        result.kind === "response" &&
        result.status === 200 &&
        healthStatus(result) === "UP"
    );
}

export function classifyReadiness(
    result: ApiResult,
): Exclude<Status, "checking"> {
    if (isUp(result)) return "ready";
    if (result.kind === "network" || result.kind === "timeout")
        return "disconnected";
    if (result.kind !== "response") return "unknown";
    const health = healthStatus(result);
    if (
        result.status === 503 &&
        (health === "DOWN" || health === "OUT_OF_SERVICE")
    )
        return "unready";
    if (result.status === 502 || result.status === 504) return "disconnected";
    if (result.status >= 500 && result.correlationId === undefined)
        return "disconnected";
    return "unknown";
}

export async function getSystemStatus(
    signal: AbortSignal,
): Promise<SystemStatus> {
    const [status, liveness, readiness] = await Promise.all([
        getJson(technicalPaths.status, signal),
        getJson(technicalPaths.liveness, signal),
        getJson(technicalPaths.readiness, signal),
    ]);
    const state = classifyReadiness(readiness);
    const backend =
        isUp(status) ||
        isUp(liveness) ||
        state === "ready" ||
        state === "unready"
            ? "connected"
            : state === "disconnected"
              ? "unavailable"
              : "uncertain";
    return {
        status: state,
        backend,
        correlationId:
            readiness.kind === "response" ? readiness.correlationId : undefined,
    };
}
