package vn.jinflow.backend.identity;

import java.util.Collections;
import java.util.EnumSet;
import java.util.Set;

/** What a member may do beyond their own work and the requests that reach them. Names are stored: never rename one. */
public enum Permission {
    MEMBER_READ,
    /** Invite people and revoke access. Handing out roles needs {@link #ROLE_ASSIGN} as well. */
    MEMBER_MANAGE,
    ROLE_ASSIGN,
    ORGANIZATION_READ,
    /** Departments and positions. */
    STRUCTURE_MANAGE,
    /** Who works where and for whom, including ending someone else's delegation. */
    ASSIGNMENT_MANAGE,
    /** See which requests are waiting, without their content, and find or name another approver. */
    REQUEST_UNBLOCK,
    /** Who asked, for which kind of request and days, and its status. Never what was written or chosen in it. */
    REQUEST_SUMMARY_READ,
    REQUEST_TYPE_MANAGE,
    LEAVE_BALANCE_READ,
    LEAVE_BALANCE_MANAGE,
    LEAVE_POLICY_MANAGE,
    AUDIT_READ;

    /** What administrators hold without being given it. Following other people's requests is not part of that work. */
    static final Set<Permission> ADMINISTRATION =
            Collections.unmodifiableSet(EnumSet.complementOf(EnumSet.of(REQUEST_SUMMARY_READ)));

    /** Whether the operations behind it can be limited to some people. The others need {@link Scope#WORKSPACE}. */
    boolean isScoped() {
        return this == REQUEST_SUMMARY_READ;
    }
}
