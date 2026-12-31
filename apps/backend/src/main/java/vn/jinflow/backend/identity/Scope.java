package vn.jinflow.backend.identity;

/** For whom a permission counts. People are placed by their assignment of today. */
public enum Scope {
    /** People whose direct manager is the holder. */
    TEAM,
    /** The holder's own department. */
    DEPARTMENT,
    /** The holder's own department and everything below it. */
    DEPARTMENT_TREE,
    WORKSPACE
}
