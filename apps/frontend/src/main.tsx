import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { createBrowserRouter, RouterProvider } from "react-router";
import { appRoutes } from "@/app/routes";
import "@/styles/main.css";

const root = document.getElementById("root");
if (!root) throw new Error("Missing application root.");

createRoot(root).render(
    <StrictMode>
        <RouterProvider router={createBrowserRouter(appRoutes)} />
    </StrictMode>,
);
