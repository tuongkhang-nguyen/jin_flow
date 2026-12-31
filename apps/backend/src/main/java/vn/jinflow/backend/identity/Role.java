package vn.jinflow.backend.identity;

import java.util.Collection;
import java.util.EnumSet;
import java.util.List;
import java.util.Map;
import java.util.Set;

/** Roles every workspace starts with. Code outside this package asks for a {@link Permission}, never for a role. */
public enum Role {
    /** Holds {@link Permission#ADMINISTRATION} without stored permissions. */
    TENANT_ADMIN("Quản trị", Map.of()),
    HR("Nhân sự", Map.of(Permission.LEAVE_BALANCE_READ, Scope.WORKSPACE)),
    /** Follows requests of a department. It has no part in who approves them. */
    DEPARTMENT_HEAD("Trưởng phòng", Map.of(Permission.REQUEST_SUMMARY_READ, Scope.DEPARTMENT_TREE));

    final String title;
    /** Stored when a workspace is created. */
    final Map<Permission, Scope> initial;

    Role(String title, Map<Permission, Scope> initial) {
        this.title = title;
        this.initial = initial;
    }

    static Set<Role> parse(List<String> names) {
        var roles = EnumSet.noneOf(Role.class);
        names.forEach(name -> roles.add(valueOf(name)));
        return roles;
    }

    static String[] names(Collection<Role> roles) {
        return roles.stream().map(Role::name).distinct().sorted().toArray(String[]::new);
    }

    static String describe(Collection<Role> roles) {
        return String.join(",", names(roles));
    }
}
