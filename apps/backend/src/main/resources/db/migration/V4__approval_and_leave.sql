-- JF.4. The approval core knows nothing about leave. Flowable owns execution, these tables own the business state.
create table approval_route (
    tenant_id uuid not null constraint fk_approval_route_workspace references workspace (id),
    request_type varchar(40) not null,
    levels integer not null default 1 constraint ck_approval_route_levels check (levels between 1 and 3),
    last_number integer not null default 0,
    constraint pk_approval_route primary key (tenant_id, request_type)
);

create table approval_request (
    id uuid constraint pk_approval_request primary key,
    tenant_id uuid not null,
    request_type varchar(40) not null,
    number integer not null,
    requester_id uuid not null,
    -- Sent by the client, so a repeated submission returns the first result.
    client_key uuid not null,
    -- Fixed at submission. Later changes of the route do not touch running requests.
    levels integer not null,
    status varchar(20) not null
        constraint ck_approval_request_status
            check (status in ('PENDING', 'RETURNED', 'APPROVED', 'REJECTED', 'WITHDRAWN')),
    round integer not null default 1,
    level integer not null default 1,
    -- Null while pending means that nobody could be found and an administrator has to step in.
    approver_id uuid,
    -- Every command states the version it was based on and moves it by one.
    version integer not null default 1,
    process_instance_id varchar(64) not null constraint uq_approval_request_process_instance_id unique,
    process_definition_id varchar(255) not null,
    task_id varchar(64),
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now(),
    constraint uq_approval_request_tenant_id_id unique (tenant_id, id),
    constraint uq_approval_request_number unique (tenant_id, request_type, number),
    constraint uq_approval_request_client_key unique (tenant_id, requester_id, client_key),
    constraint fk_approval_request_approval_route foreign key (tenant_id, request_type)
        references approval_route (tenant_id, request_type),
    constraint fk_approval_request_requester foreign key (tenant_id, requester_id) references membership (tenant_id, id),
    constraint fk_approval_request_approver foreign key (tenant_id, approver_id) references membership (tenant_id, id),
    constraint ck_approval_request_self check (approver_id <> requester_id),
    constraint ck_approval_request_level check (level between 1 and levels),
    constraint ck_approval_request_task check ((status in ('PENDING', 'RETURNED')) = (task_id is not null)),
    constraint ck_approval_request_approver check (approver_id is null or status = 'PENDING')
);
create index ix_approval_request_tenant_id_approver_id on approval_request (tenant_id, approver_id)
    where status = 'PENDING';

-- Append-only history. The unique version allows exactly one command per state of a request.
create table approval_event (
    id bigint generated always as identity constraint pk_approval_event primary key,
    tenant_id uuid not null,
    request_id uuid not null,
    version integer not null,
    round integer not null,
    level integer not null,
    kind varchar(20) not null
        constraint ck_approval_event_kind
            check (kind in ('SUBMITTED', 'APPROVED', 'RETURNED', 'REJECTED', 'WITHDRAWN', 'REROUTED')),
    actor_id uuid not null,
    reason varchar(500),
    occurred_at timestamptz not null default now(),
    constraint uq_approval_event_version unique (tenant_id, request_id, version),
    constraint fk_approval_event_approval_request foreign key (tenant_id, request_id)
        references approval_request (tenant_id, id),
    constraint fk_approval_event_actor foreign key (tenant_id, actor_id) references membership (tenant_id, id),
    constraint ck_approval_event_reason check ((kind in ('RETURNED', 'REJECTED')) = (reason is not null))
);

-- One row per submission round, so an earlier version of the request stays readable.
create table leave_request (
    tenant_id uuid not null,
    request_id uuid not null,
    round integer not null,
    starts_on date not null,
    ends_on date not null,
    constraint pk_leave_request primary key (tenant_id, request_id, round),
    constraint fk_leave_request_approval_request foreign key (tenant_id, request_id)
        references approval_request (tenant_id, id),
    constraint ck_leave_request_period check (starts_on <= ends_on)
);
