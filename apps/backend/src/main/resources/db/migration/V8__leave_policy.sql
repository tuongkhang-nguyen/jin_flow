-- JF.7. One policy per workspace. Without a row the defaults in LeavePolicy apply.
create table leave_policy (
    tenant_id uuid not null constraint pk_leave_policy primary key
        constraint fk_leave_policy_workspace references workspace (id),
    revision integer not null,
    content jsonb not null
);

-- Only people whose annual leave differs from the policy.
create table leave_entitlement (
    tenant_id uuid not null,
    member_id uuid not null,
    year integer not null,
    days numeric(5, 2) not null constraint ck_leave_entitlement_days check (days between 0 and 366),
    constraint pk_leave_entitlement primary key (tenant_id, member_id, year),
    constraint fk_leave_entitlement_membership foreign key (tenant_id, member_id) references membership (tenant_id, id)
);

-- Requests from before JF.7 have no type and no number of days. They never count against annual leave.
alter table leave_request
    add column type varchar(40),
    add column start_time time,
    add column end_time time,
    add column days numeric(7, 4),
    add constraint ck_leave_request_type check ((type is null) = (days is null)),
    add constraint ck_leave_request_time check (
        (start_time is null and end_time is null)
        or (start_time is not null and end_time is not null and starts_on = ends_on and start_time < end_time));

-- Fixed when the request is sent. A period over New Year takes days from both years.
create table leave_usage (
    tenant_id uuid not null,
    request_id uuid not null,
    round integer not null,
    year integer not null,
    days numeric(7, 4) not null constraint ck_leave_usage_days check (days > 0),
    constraint pk_leave_usage primary key (tenant_id, request_id, round, year),
    constraint fk_leave_usage_leave_request foreign key (tenant_id, request_id, round)
        references leave_request (tenant_id, request_id, round)
);

-- Cancelling approved leave is a request of its own (OPEN-02). It repeats the period of its target.
create table leave_cancellation (
    tenant_id uuid not null,
    request_id uuid not null,
    target_id uuid not null,
    constraint pk_leave_cancellation primary key (tenant_id, request_id),
    constraint fk_leave_cancellation_approval_request foreign key (tenant_id, request_id)
        references approval_request (tenant_id, id),
    constraint fk_leave_cancellation_target foreign key (tenant_id, target_id)
        references approval_request (tenant_id, id),
    constraint ck_leave_cancellation_self check (target_id <> request_id)
);
create index ix_leave_cancellation_tenant_id_target_id on leave_cancellation (tenant_id, target_id);

alter table leave_draft
    add column type varchar(40),
    add column start_time time,
    add column end_time time,
    drop constraint ck_leave_draft_content,
    add constraint ck_leave_draft_content check (starts_on is not null or ends_on is not null or type is not null);
