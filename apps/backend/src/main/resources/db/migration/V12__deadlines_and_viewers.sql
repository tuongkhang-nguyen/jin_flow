-- JF.12c. A place in a step can have a deadline in working time. Null means that it may wait forever.
alter table approval_slot
    add column due_at timestamptz,
    -- Cleared when the reminder was given, so it is never repeated.
    add column remind_at timestamptz,
    add column overdue boolean not null default false,
    add constraint ck_approval_slot_deadline
        check (due_at is not null or (remind_at is null and not overdue));
create index ix_approval_slot_remind_at on approval_slot (remind_at) where not decided and remind_at is not null;
create index ix_approval_slot_due_at on approval_slot (due_at) where not decided and not overdue;

-- Who is told at which point of the route. Fixed when the request is sent, like the steps.
alter table approval_request add column informs jsonb not null default '[]'::jsonb;

-- People who may read a request without deciding on it (AP-16).
create table approval_viewer (
    tenant_id uuid not null,
    request_id uuid not null,
    member_id uuid not null,
    created_at timestamptz not null default now(),
    constraint pk_approval_viewer primary key (tenant_id, request_id, member_id),
    constraint fk_approval_viewer_approval_request foreign key (tenant_id, request_id)
        references approval_request (tenant_id, id),
    constraint fk_approval_viewer_membership foreign key (tenant_id, member_id) references membership (tenant_id, id)
);
create index ix_approval_viewer_tenant_id_member_id on approval_viewer (tenant_id, member_id);

-- ESCALATED is done by the system. The actor is whose place was taken over, the related person took it.
alter table approval_event
    drop constraint ck_approval_event_kind,
    drop constraint ck_approval_event_related,
    add constraint ck_approval_event_kind check (kind in ('SUBMITTED', 'APPROVED', 'RETURNED', 'SENT_BACK', 'REJECTED',
        'WITHDRAWN', 'REROUTED', 'REASSIGNED', 'ESCALATED')),
    add constraint ck_approval_event_related check (case
        when kind in ('REASSIGNED', 'ESCALATED') then related_id is not null
        when kind in ('APPROVED', 'RETURNED', 'SENT_BACK', 'REJECTED') then true
        else related_id is null end);

alter table notification
    drop constraint ck_notification_kind,
    add constraint ck_notification_kind check (kind in ('APPROVAL_NEEDED', 'DUE_SOON', 'OVERDUE', 'BLOCKED',
        'UNATTENDED', 'INFORMED', 'RETURNED', 'APPROVED', 'REJECTED'));
