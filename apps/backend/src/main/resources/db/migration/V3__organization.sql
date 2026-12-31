-- JF.3b. Organization data. Dates are calendar days in the business time zone.
create table department (
    id uuid constraint pk_department primary key,
    tenant_id uuid not null constraint fk_department_workspace references workspace (id),
    parent_id uuid,
    name varchar(100) not null constraint ck_department_name check (btrim(name) <> ''),
    archived boolean not null default false,
    constraint uq_department_tenant_id_id unique (tenant_id, id),
    constraint fk_department_department foreign key (tenant_id, parent_id) references department (tenant_id, id),
    constraint ck_department_parent check (parent_id <> id)
);
create unique index uq_department_tenant_id_parent_id_name on department (tenant_id, parent_id, lower(name))
    nulls not distinct where not archived;

create table job_position (
    id uuid constraint pk_job_position primary key,
    tenant_id uuid not null constraint fk_job_position_workspace references workspace (id),
    name varchar(100) not null constraint ck_job_position_name check (btrim(name) <> ''),
    archived boolean not null default false,
    constraint uq_job_position_tenant_id_id unique (tenant_id, id)
);
create unique index uq_job_position_tenant_id_name on job_position (tenant_id, lower(name)) where not archived;

-- The row in force on a day is the latest valid_from up to that day, so periods cannot overlap.
-- Rows are never edited. A correction marks the old row as replaced and adds a new one.
create table assignment (
    id uuid constraint pk_assignment primary key,
    tenant_id uuid not null,
    membership_id uuid not null,
    valid_from date not null,
    department_id uuid,
    position_id uuid,
    manager_id uuid,
    created_by uuid not null constraint fk_assignment_user_account references user_account (id),
    created_at timestamptz not null default now(),
    replaced_at timestamptz,
    constraint fk_assignment_membership foreign key (tenant_id, membership_id) references membership (tenant_id, id),
    constraint fk_assignment_department foreign key (tenant_id, department_id) references department (tenant_id, id),
    constraint fk_assignment_job_position foreign key (tenant_id, position_id) references job_position (tenant_id, id),
    constraint fk_assignment_manager foreign key (tenant_id, manager_id) references membership (tenant_id, id),
    constraint ck_assignment_manager check (manager_id <> membership_id)
);
create unique index uq_assignment_tenant_id_membership_id_valid_from
    on assignment (tenant_id, membership_id, valid_from) where replaced_at is null;

create table delegation (
    id uuid constraint pk_delegation primary key,
    tenant_id uuid not null,
    delegator_id uuid not null,
    delegate_id uuid not null,
    request_type varchar(40) not null,
    starts_on date not null,
    ends_on date not null,
    created_at timestamptz not null default now(),
    revoked_at timestamptz,
    constraint fk_delegation_delegator foreign key (tenant_id, delegator_id) references membership (tenant_id, id),
    constraint fk_delegation_delegate foreign key (tenant_id, delegate_id) references membership (tenant_id, id),
    constraint ck_delegation_parties check (delegator_id <> delegate_id),
    constraint ck_delegation_period check (starts_on <= ends_on)
);
create index ix_delegation_tenant_id_delegator_id on delegation (tenant_id, delegator_id) where revoked_at is null;
create index ix_delegation_tenant_id_delegate_id on delegation (tenant_id, delegate_id) where revoked_at is null;
