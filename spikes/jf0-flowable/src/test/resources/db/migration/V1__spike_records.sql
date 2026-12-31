create table spike_leave (
    tenant_id varchar(64) not null,
    id uuid not null,
    requester varchar(64) not null,
    status varchar(24) not null,
    process_id varchar(64),
    primary key (tenant_id, id),
    unique (tenant_id, process_id)
);

create table spike_decision (
    tenant_id varchar(64) not null,
    leave_id uuid not null,
    task_id varchar(64) not null,
    actor varchar(64) not null,
    decision varchar(24) not null,
    primary key (tenant_id, task_id),
    foreign key (tenant_id, leave_id) references spike_leave (tenant_id, id)
);
