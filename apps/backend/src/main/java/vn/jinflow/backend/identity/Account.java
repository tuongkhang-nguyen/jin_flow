package vn.jinflow.backend.identity;

import java.io.Serializable;
import java.util.UUID;

/** Signed-in principal. Reloaded from the database on every request. */
public record Account(UUID id, String email, String displayName, boolean platformAdmin, int credentialVersion)
        implements Serializable {}
