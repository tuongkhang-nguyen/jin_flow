import { fileURLToPath } from "node:url";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig, loadEnv } from "vite";
import { technicalPaths } from "./src/features/system-status/endpoints.ts";

// Cùng danh sách với nginx.conf.
const applicationApi =
    "^/api/(session|invitations|password-resets|account|workspaces|platform)(/|\\?|$)";

export default defineConfig(({ mode }) => {
    const env = loadEnv(mode, process.cwd(), "JINFLOW_BACKEND_TARGET");
    const target = new URL(
        env.JINFLOW_BACKEND_TARGET || "http://127.0.0.1:8081",
    );
    if (
        target.protocol !== "http:" ||
        target.hostname !== "127.0.0.1" ||
        target.username ||
        target.password ||
        target.pathname !== "/" ||
        target.search ||
        target.hash
    ) {
        throw new Error(
            "JINFLOW_BACKEND_TARGET must be a loopback HTTP origin.",
        );
    }

    const proxy = Object.fromEntries(
        [
            ...Object.values(technicalPaths).map((path) => `^${path}$`),
            applicationApi,
        ].map((pattern) => [pattern, { target: target.origin }]),
    );
    return {
        plugins: [react(), tailwindcss()],
        envPrefix: [],
        resolve: {
            alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) },
        },
        server: { host: "127.0.0.1", port: 5174, strictPort: true, proxy },
        preview: { host: "127.0.0.1", port: 4173, strictPort: true, proxy },
    };
});
