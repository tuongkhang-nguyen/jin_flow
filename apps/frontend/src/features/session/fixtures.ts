import type { Permission, Role } from "./session";

/** Không gồm quyền xem đơn của người khác. */
const administration: Permission[] = [
    "MEMBER_READ",
    "MEMBER_MANAGE",
    "ROLE_ASSIGN",
    "ORGANIZATION_READ",
    "STRUCTURE_MANAGE",
    "ASSIGNMENT_MANAGE",
    "REQUEST_UNBLOCK",
    "REQUEST_TYPE_MANAGE",
    "LEAVE_BALANCE_READ",
    "LEAVE_BALANCE_MANAGE",
    "LEAVE_POLICY_MANAGE",
    "AUDIT_READ",
];

/** Chỉ dùng trong test. Quyền ban đầu của các vai trò có sẵn, giống backend. */
export function permissionsOf(roles: readonly Role[]): Permission[] {
    const granted = new Set<Permission>();
    if (roles.includes("TENANT_ADMIN"))
        administration.forEach((permission) => granted.add(permission));
    if (roles.includes("HR")) granted.add("LEAVE_BALANCE_READ");
    if (roles.includes("DEPARTMENT_HEAD")) granted.add("REQUEST_SUMMARY_READ");
    return [...granted];
}
