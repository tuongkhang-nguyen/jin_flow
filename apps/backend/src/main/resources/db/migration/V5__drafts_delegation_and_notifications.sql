-- JF.5a. A draft belongs to one member and never reaches the engine. Its id becomes the client key on submission.
create table leave_draft (
    tenant_id uuid not null,
    member_id uuid not null,
    id uuid not null,
    starts_on date,
    ends_on date,
    updated_at timestamptz not null default now(),
    constraint pk_leave_draft primary key (tenant_id, member_id, id),
    constraint fk_leave_draft_membership foreign key (tenant_id, member_id) references membership (tenant_id, id),
    constraint ck_leave_draft_content check (starts_on is not null or ends_on is not null)
);

-- The second person of an event: whom a delegate decided for, or who received a reassigned request.
alter table approval_event
    add column related_id uuid,
    add constraint fk_approval_event_related foreign key (tenant_id, related_id) references membership (tenant_id, id),
    drop constraint ck_approval_event_kind,
    drop constraint ck_approval_event_reason,
    add constraint ck_approval_event_kind check (kind in
        ('SUBMITTED', 'APPROVED', 'RETURNED', 'REJECTED', 'WITHDRAWN', 'REROUTED', 'REASSIGNED')),
    add constraint ck_approval_event_reason
        check ((kind in ('RETURNED', 'REJECTED', 'REASSIGNED')) = (reason is not null)),
    add constraint ck_approval_event_related check (case kind
        when 'REASSIGNED' then related_id is not null
        when 'APPROVED' then true when 'RETURNED' then true when 'REJECTED' then true
        else related_id is null end);

alter table audit_event
    add column related_id uuid,
    add constraint fk_audit_event_related foreign key (tenant_id, related_id) references membership (tenant_id, id);

-- What the current state of a request asks from whom. Each command replaces the rows of its request.
create table notification (
    tenant_id uuid not null,
    member_id uuid not null,
    request_id uuid not null,
    kind varchar(20) not null
        constraint ck_notification_kind
            check (kind in ('APPROVAL_NEEDED', 'BLOCKED', 'RETURNED', 'APPROVED', 'REJECTED')),
    created_at timestamptz not null default now(),
    read_at timestamptz,
    constraint pk_notification primary key (tenant_id, member_id, request_id),
    constraint fk_notification_membership foreign key (tenant_id, member_id) references membership (tenant_id, id),
    constraint fk_notification_approval_request foreign key (tenant_id, request_id)
        references approval_request (tenant_id, id)
);
create index ix_notification_tenant_id_request_id on notification (tenant_id, request_id);
