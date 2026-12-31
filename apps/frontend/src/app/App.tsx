import { Navigate, Route, Routes } from "react-router";
import { lazy, Suspense } from "react";
import { WorkspacesPage } from "@/features/platform/WorkspacesPage";
import {
    AccountPage,
    InvitationPage,
    LoginPage,
    RequirePlatformAdmin,
    RequireSession,
    ResetPasswordPage,
} from "@/features/session/SessionPages";
import {
    NewRequestPage,
    RequestAdminPage,
    RequestDetailPage,
    RequestListPage,
    RequestsLayout,
} from "@/features/requests/RequestPages";
import { TypeBuilderPage } from "@/features/requests/TypeBuilder";
import { TypeListPage, TypeTemplatesPage } from "@/features/requests/TypePages";
import { RequestOverviewPage } from "@/features/requests/Overview";
import { LeavePolicyPage } from "@/features/requests/LeavePolicyPage";
import { NotificationsPage } from "@/features/requests/Notifications";
import { SystemStatusPage } from "@/features/system-status/SystemStatusPage";
import {
    AuditPage,
    DelegationRoute,
    MembersPage,
    NoWorkspace,
    OrganizationRoute,
} from "@/features/workspace/WorkspacePages";
import { ApplicationShell } from "./ApplicationShell";
import { platformPath, showcasePath } from "./navigation";
import { LoadingState } from "@/components/ui/feedback";

const Showcase = import.meta.env.DEV
    ? lazy(() => import("@/features/design-system/Showcase"))
    : null;
/** Bản thử, xem TypeTrialPage. Bản production không chứa trang này. */
const TypeTrial = import.meta.env.DEV
    ? lazy(() => import("@/features/type-trial/TypeTrialPage"))
    : null;
/** Bản phác thảo toàn ứng dụng, có khung và menu riêng. */
const Sketch = import.meta.env.DEV
    ? lazy(() => import("@/features/sketch/SketchApp"))
    : null;

export function App() {
    return (
        <Routes>
            {Sketch && (
                <Route
                    path="/dev/ui/phac-thao/*"
                    element={
                        <Suspense fallback={<LoadingState />}>
                            <Sketch />
                        </Suspense>
                    }
                />
            )}
            <Route element={<ApplicationShell />}>
                <Route path="/" element={<SystemStatusPage />} />
                <Route path="/login" element={<LoginPage />} />
                <Route path="/invite" element={<InvitationPage />} />
                <Route path="/reset" element={<ResetPasswordPage />} />
                <Route element={<RequireSession />}>
                    <Route path="/account" element={<AccountPage />} />
                    <Route element={<RequirePlatformAdmin />}>
                        <Route
                            path={platformPath}
                            element={<WorkspacesPage />}
                        />
                    </Route>
                    <Route
                        path="/w/:workspaceId/requests"
                        element={<RequestsLayout missing={<NoWorkspace />} />}
                    >
                        <Route
                            index
                            element={
                                <RequestListPage key="inbox" list="inbox" />
                            }
                        />
                        <Route
                            path="mine"
                            element={<RequestListPage key="mine" list="mine" />}
                        />
                        <Route
                            path="informed"
                            element={
                                <RequestListPage
                                    key="informed"
                                    list="informed"
                                />
                            }
                        />
                        <Route
                            path="overview"
                            element={<RequestOverviewPage />}
                        />
                        <Route path="new" element={<NewRequestPage />} />
                        <Route path="admin" element={<RequestAdminPage />} />
                        <Route path="leave" element={<LeavePolicyPage />} />
                        <Route path="types" element={<TypeListPage />} />
                        <Route
                            path="types/templates"
                            element={<TypeTemplatesPage />}
                        />
                        <Route
                            path="types/:code/:tab?"
                            element={<TypeBuilderPage />}
                        />
                        <Route
                            path=":requestId"
                            element={<RequestDetailPage />}
                        />
                    </Route>
                    <Route
                        path="/w/:workspaceId/notifications"
                        element={<RequestsLayout missing={<NoWorkspace />} />}
                    >
                        <Route index element={<NotificationsPage />} />
                    </Route>
                    <Route
                        path="/w/:workspaceId/members"
                        element={<MembersPage />}
                    />
                    <Route
                        path="/w/:workspaceId/organization"
                        element={<OrganizationRoute />}
                    />
                    <Route
                        path="/w/:workspaceId/delegations"
                        element={<DelegationRoute />}
                    />
                    <Route
                        path="/w/:workspaceId/audit"
                        element={<AuditPage />}
                    />
                </Route>
                {Showcase && (
                    <Route
                        path={showcasePath}
                        element={
                            <Suspense fallback={<LoadingState />}>
                                <Showcase />
                            </Suspense>
                        }
                    />
                )}
                {TypeTrial && (
                    <Route
                        path="/dev/ui/tao-loai-don"
                        element={
                            <Suspense fallback={<LoadingState />}>
                                <TypeTrial />
                            </Suspense>
                        }
                    />
                )}
            </Route>
            <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
    );
}
