import type { RouteObject } from "react-router";
import { SessionProvider } from "@/features/session/session";
import { App } from "./App";

/** Một route bọc cả ứng dụng, vì chỉ data router mới chặn được việc chuyển trang. */
export const appRoutes: RouteObject[] = [
    {
        path: "*",
        element: (
            <SessionProvider>
                <App />
            </SessionProvider>
        ),
    },
];
