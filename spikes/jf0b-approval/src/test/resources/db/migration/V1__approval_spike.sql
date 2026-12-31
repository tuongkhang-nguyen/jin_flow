create table spike_member (
    tenant_id varchar(64) not null,
    id varchar(64) not null,
    manager_id varchar(64),
    role varchar(24),
    primary key (tenant_id, id),
    foreign key (tenant_id, manager_id) references spike_member (tenant_id, id)
);

create table spike_request (
    tenant_id varchar(64) not null,
    id uuid not null,
    requester varchar(64) not null,
    status varchar(24) not null,
    process_id varchar(64),
    primary key (tenant_id, id),
    unique (tenant_id, process_id),
    foreign key (tenant_id, requester) references spike_member (tenant_id, id)
);

create table spike_audit (
    seq bigint generated always as identity primary key,
    tenant_id varchar(64) not null,
    request_id uuid not null,
    task_id varchar(64),
    step varchar(24),
    actor varchar(64) not null,
    action varchar(24) not null,
    detail varchar(128),
    foreign key (tenant_id, request_id) references spike_request (tenant_id, id)
);

-- A task can receive one decision only. Reassignment is audited separately.
create unique index uq_spike_audit_decision on spike_audit (tenant_id, task_id)
    where action in ('APPROVE', 'REJECT', 'RETURN');
