type JsonResponse = {
    kind: "response";
    status: number;
    body: unknown;
    correlationId?: string;
    problemCode?: string;
};

export type ApiResult =
    JsonResponse | { kind: "network" | "timeout" | "cancelled" };

export type Method = "GET" | "POST" | "PUT" | "DELETE";
export type PageResult<T> = {
    items: T[];
    page: number;
    pageSize: number;
    total: number;
};

export function pageCount(result: PageResult<unknown>) {
    return Math.max(1, Math.ceil(result.total / result.pageSize));
}

export function isOk(result: ApiResult): result is JsonResponse {
    return (
        result.kind === "response" &&
        result.status >= 200 &&
        result.status < 300
    );
}

/** Endpoint kỹ thuật công khai, không gửi cookie. */
export function getJson(
    path: `/${string}`,
    signal: AbortSignal,
    timeoutMs?: number,
) {
    return request(path, { credentials: "omit" }, signal, timeoutMs);
}

/** API ứng dụng dùng session cookie. Lệnh ghi gửi kèm mã CSRF từ cookie. */
export function callApi(
    method: Method,
    path: `/${string}`,
    { body, signal }: { body?: unknown; signal?: AbortSignal } = {},
) {
    const headers: Record<string, string> = {};
    if (body !== undefined) headers["Content-Type"] = "application/json";
    if (method !== "GET") {
        const token = /(?:^|;\s*)XSRF-TOKEN=([^;]+)/.exec(document.cookie)?.[1];
        if (token) headers["X-XSRF-TOKEN"] = decodeURIComponent(token);
    }
    return request(
        path,
        {
            method,
            headers,
            body: body === undefined ? undefined : JSON.stringify(body),
            credentials: "same-origin",
        },
        signal ?? new AbortController().signal,
    );
}

async function request(
    path: string,
    init: RequestInit,
    signal: AbortSignal,
    timeoutMs = 40_000,
): Promise<ApiResult> {
    if (signal.aborted) return { kind: "cancelled" };
    const deadline = new AbortController();
    const timer = setTimeout(() => deadline.abort(), timeoutMs);
    try {
        const response = await fetch(path, {
            ...init,
            headers: {
                ...init.headers,
                Accept: "application/json, application/problem+json, application/vnd.spring-boot.actuator.v3+json",
            },
            cache: "no-store",
            signal: AbortSignal.any([signal, deadline.signal]),
        });
        const contentType = response.headers.get("content-type");
        let body: unknown = null;
        if (
            contentType &&
            /^application\/(?:[\w.-]+\+)?json(?:\s*;|$)/i.test(contentType)
        ) {
            try {
                body = (await response.json()) as unknown;
            } catch (error) {
                if (!(error instanceof SyntaxError)) throw error;
            }
        }
        const id = response.headers.get("x-correlation-id");
        const correlationId =
            id && /^[0-9a-f-]{36}$/i.test(id) ? id : undefined;
        const code =
            body && typeof body === "object" && "code" in body
                ? body.code
                : undefined;
        const problemCode =
            typeof code === "string" && /^[A-Z_]{1,48}$/.test(code)
                ? code
                : undefined;
        return {
            kind: "response",
            status: response.status,
            body,
            correlationId,
            problemCode,
        };
    } catch {
        if (signal.aborted) return { kind: "cancelled" };
        return { kind: deadline.signal.aborted ? "timeout" : "network" };
    } finally {
        clearTimeout(timer);
    }
}
