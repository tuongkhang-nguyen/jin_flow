-- JF.3a. Accounts are shared across workspaces. Every tenant-scoped row carries tenant_id.
create table user_account (
    id uuid constraint pk_user_account primary key,
    email varchar(254) not null constraint uq_user_account_email unique,
    display_name varchar(100) not null,
    password_hash varchar(200) not null,
    -- Sessions keep the version they were opened with. A password change invalidates the others.
    credential_version integer not null default 1,
    platform_admin boolean not null default false,
    failed_logins integer not null default 0,
    locked_until timestamptz,
    created_at timestamptz not null default now(),
    constraint ck_user_account_email check (email = lower(btrim(email)) and email <> '')
);

create table workspace (
    id uuid constraint pk_workspace primary key,
    name varchar(120) not null constraint ck_workspace_name check (btrim(name) <> ''),
    status varchar(20) not null default 'ACTIVE'
        constraint ck_workspace_status check (status in ('ACTIVE', 'SUSPENDED')),
    created_by uuid not null constraint fk_workspace_user_account references user_account (id),
    created_at timestamptz not null default now()
);

create table membership (
    id uuid constraint pk_membership primary key,
    tenant_id uuid not null constraint fk_membership_workspace references workspace (id),
    account_id uuid not null constraint fk_membership_user_account references user_account (id),
    roles text[] not null default '{}'
        constraint ck_membership_roles check (roles <@ array['TENANT_ADMIN', 'HR']),
    status varchar(20) not null default 'ACTIVE'
        constraint ck_membership_status check (status in ('ACTIVE', 'REVOKED')),
    created_at timestamptz not null default now(),
    -- Target for composite foreign keys from tenant-scoped tables.
    constraint uq_membership_tenant_id_id unique (tenant_id, id),
    constraint uq_membership_tenant_id_account_id unique (tenant_id, account_id)
);
create index ix_membership_account_id on membership (account_id);

create table invitation (
    id uuid constraint pk_invitation primary key,
    tenant_id uuid not null constraint fk_invitation_workspace references workspace (id),
    email varchar(254) not null constraint ck_invitation_email check (email = lower(btrim(email)) and email <> ''),
    roles text[] not null default '{}'
        constraint ck_invitation_roles check (roles <@ array['TENANT_ADMIN', 'HR']),
    -- SHA-256 of the one-time token. The token itself is shown once and never stored.
    token_hash char(64) not null constraint uq_invitation_token_hash unique,
    status varchar(20) not null default 'PENDING'
        constraint ck_invitation_status check (status in ('PENDING', 'ACCEPTED', 'CANCELLED')),
    expires_at timestamptz not null,
    created_by uuid not null constraint fk_invitation_user_account references user_account (id),
    created_at timestamptz not null default now()
);
create unique index uq_invitation_tenant_id_email_pending on invitation (tenant_id, email) where status = 'PENDING';

create table password_reset (
    account_id uuid constraint pk_password_reset primary key
        constraint fk_password_reset_user_account references user_account (id),
    token_hash char(64) not null constraint uq_password_reset_token_hash unique,
    expires_at timestamptz not null
);

create table audit_event (
    id bigint generated always as identity constraint pk_audit_event primary key,
    -- Null only for platform operations outside any workspace.
    tenant_id uuid constraint fk_audit_event_workspace references workspace (id),
    -- Null only for the bootstrap of the first platform administrator.
    actor_id uuid constraint fk_audit_event_user_account references user_account (id),
    action varchar(60) not null,
    target_id uuid,
    detail varchar(300),
    correlation_id varchar(36),
    occurred_at timestamptz not null default now()
);
create index ix_audit_event_tenant_id_id on audit_event (tenant_id, id desc);
