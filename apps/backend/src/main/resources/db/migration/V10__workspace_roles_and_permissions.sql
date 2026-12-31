-- JF.10a. Rights come from permissions of a role instead of role names. Nobody gains or loses anything here.
create table workspace_role (
    id uuid constraint pk_workspace_role primary key,
    tenant_id uuid not null constraint fk_workspace_role_workspace references workspace (id),
    -- TENANT_ADMIN always holds every permission, so it has no rows in workspace_role_permission.
    code varchar(40) not null constraint ck_workspace_role_code check (code in ('TENANT_ADMIN', 'HR')),
    name varchar(100) not null constraint ck_workspace_role_name check (btrim(name) <> ''),
    constraint uq_workspace_role_tenant_id_id unique (tenant_id, id),
    constraint uq_workspace_role_tenant_id_code unique (tenant_id, code)
);
create unique index uq_workspace_role_tenant_id_name on workspace_role (tenant_id, lower(name));

create table workspace_role_permission (
    tenant_id uuid not null,
    role_id uuid not null,
    permission varchar(60) not null,
    constraint pk_workspace_role_permission primary key (tenant_id, role_id, permission),
    constraint fk_workspace_role_permission_role foreign key (tenant_id, role_id)
        references workspace_role (tenant_id, id)
);

create table role_grant (
    id uuid constraint pk_role_grant primary key,
    tenant_id uuid not null,
    role_id uuid not null,
    membership_id uuid not null,
    constraint fk_role_grant_role foreign key (tenant_id, role_id) references workspace_role (tenant_id, id),
    constraint fk_role_grant_membership foreign key (tenant_id, membership_id) references membership (tenant_id, id),
    constraint uq_role_grant_tenant_id_membership_id_role_id unique (tenant_id, membership_id, role_id)
);
create index ix_role_grant_tenant_id_role_id on role_grant (tenant_id, role_id);

alter table invitation add constraint uq_invitation_tenant_id_id unique (tenant_id, id);
create table invitation_role (
    tenant_id uuid not null,
    invitation_id uuid not null,
    role_id uuid not null,
    constraint pk_invitation_role primary key (tenant_id, invitation_id, role_id),
    constraint fk_invitation_role_invitation foreign key (tenant_id, invitation_id)
        references invitation (tenant_id, id),
    constraint fk_invitation_role_role foreign key (tenant_id, role_id) references workspace_role (tenant_id, id)
);

insert into workspace_role (id, tenant_id, code, name)
select gen_random_uuid(), w.id, r.code, r.name
from workspace w cross join (values ('TENANT_ADMIN', 'Quản trị'), ('HR', 'Nhân sự')) as r (code, name);

insert into workspace_role_permission (tenant_id, role_id, permission)
select tenant_id, id, 'LEAVE_BALANCE_READ' from workspace_role where code = 'HR';

insert into role_grant (id, tenant_id, role_id, membership_id)
select gen_random_uuid(), m.tenant_id, r.id, m.id
from membership m join workspace_role r on r.tenant_id = m.tenant_id and r.code = any (m.roles);

insert into invitation_role (tenant_id, invitation_id, role_id)
select i.tenant_id, i.id, r.id
from invitation i join workspace_role r on r.tenant_id = i.tenant_id and r.code = any (i.roles);

alter table membership drop column roles;
alter table invitation drop column roles;
