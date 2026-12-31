-- JF.7a. Rules apply from their day on. Types and holidays stay in leave_policy and apply at once.
create table leave_rules (
    tenant_id uuid not null constraint fk_leave_rules_workspace references workspace (id),
    valid_from date not null,
    content jsonb not null,
    constraint pk_leave_rules primary key (tenant_id, valid_from)
);

-- First and last day of work. Without a row the person gets the full days of every year.
create table leave_employment (
    tenant_id uuid not null,
    member_id uuid not null,
    started_on date,
    ended_on date,
    constraint pk_leave_employment primary key (tenant_id, member_id),
    constraint fk_leave_employment_membership foreign key (tenant_id, member_id) references membership (tenant_id, id),
    constraint ck_leave_employment_content check (started_on is not null or ended_on is not null),
    constraint ck_leave_employment_order check (ended_on >= started_on)
);

-- The number of levels becomes a leave rule. Workspaces that changed only that get the defaults of JF.7 around it.
insert into leave_policy (tenant_id, revision, content)
select tenant_id, 1, '{
    "types": [{"code": "ANNUAL", "name": "Phép năm", "archived": false},
              {"code": "UNPAID", "name": "Nghỉ không lương", "archived": false},
              {"code": "OTHER", "name": "Nghỉ chế độ khác", "archived": false}],
    "workdays": ["MONDAY", "TUESDAY", "WEDNESDAY", "THURSDAY", "FRIDAY"],
    "workStart": "08:00", "workEnd": "17:00", "breakStart": "12:00", "breakEnd": "13:00",
    "annualDays": 12, "holidays": []}'::jsonb
from approval_route
where request_type = 'LEAVE' and levels <> 1
on conflict (tenant_id) do nothing;

insert into leave_rules (tenant_id, valid_from, content)
select p.tenant_id, date '2000-01-01', (p.content - 'types' - 'holidays') || jsonb_build_object(
    'seniorityYears', 5, 'levels', coalesce(r.levels, 1), 'longFrom', null, 'longLevels', null)
from leave_policy p
left join approval_route r on r.tenant_id = p.tenant_id and r.request_type = 'LEAVE';

update leave_policy
set content = jsonb_build_object('types', content -> 'types', 'holidays', content -> 'holidays');

alter table approval_route drop column levels;
