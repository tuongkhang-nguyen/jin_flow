-- JF.5c. A step can wait for several people. One row per approver of the current step, fixed when the step starts.
create table approval_slot (
    tenant_id uuid not null,
    request_id uuid not null,
    slot integer not null,
    requester_id uuid not null,
    -- Null means that nobody could be found for this place.
    approver_id uuid,
    task_id varchar(64) not null,
    decided boolean not null default false,
    constraint pk_approval_slot primary key (tenant_id, request_id, slot),
    constraint fk_approval_slot_approval_request foreign key (tenant_id, request_id)
        references approval_request (tenant_id, id),
    constraint fk_approval_slot_approver foreign key (tenant_id, approver_id) references membership (tenant_id, id),
    constraint ck_approval_slot_self check (approver_id <> requester_id)
);
create index ix_approval_slot_tenant_id_approver_id on approval_slot (tenant_id, approver_id) where not decided;

insert into approval_slot (tenant_id, request_id, slot, requester_id, approver_id, task_id)
select tenant_id, id, 0, requester_id, approver_id, task_id from approval_request where status = 'PENDING';

-- The version at which the current step started. Parallel approvers may state any version since then.
alter table approval_request add column step_version integer;
update approval_request set step_version = version;
alter table approval_request
    alter column step_version set not null,
    alter column step_version set default 1,
    add constraint ck_approval_request_step_version check (step_version between 1 and version),
    drop constraint ck_approval_request_self,
    drop constraint ck_approval_request_task,
    drop constraint ck_approval_request_approver,
    drop column approver_id,
    drop column task_id;

-- based_on is the version the client stated, which identifies a repeated command.
alter table approval_event
    add column based_on integer,
    add column target_level integer;
update approval_event set based_on = version - 1;
alter table approval_event
    alter column based_on set not null,
    add constraint ck_approval_event_based_on check (based_on < version),
    drop constraint ck_approval_event_kind,
    drop constraint ck_approval_event_reason,
    drop constraint ck_approval_event_related,
    add constraint ck_approval_event_kind check (kind in ('SUBMITTED', 'APPROVED', 'RETURNED', 'SENT_BACK', 'REJECTED',
        'WITHDRAWN', 'REROUTED', 'REASSIGNED')),
    add constraint ck_approval_event_reason
        check ((kind in ('RETURNED', 'SENT_BACK', 'REJECTED', 'REASSIGNED')) = (reason is not null)),
    add constraint ck_approval_event_related check (case
        when kind = 'REASSIGNED' then related_id is not null
        when kind in ('APPROVED', 'RETURNED', 'SENT_BACK', 'REJECTED') then true
        else related_id is null end),
    add constraint ck_approval_event_target_level check (case kind
        when 'SENT_BACK' then target_level is not null and target_level between 1 and level - 1
        else target_level is null end);
