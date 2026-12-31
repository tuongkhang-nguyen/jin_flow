-- JF.10b. A permission of a role says for whom it counts. Existing ones keep counting for the whole workspace.
alter table workspace_role_permission add column scope varchar(20) not null default 'WORKSPACE'
    constraint ck_workspace_role_permission_scope check (scope in ('TEAM', 'DEPARTMENT', 'DEPARTMENT_TREE', 'WORKSPACE'));
-- From here on every row has to say it, so nothing becomes workspace-wide by omission.
alter table workspace_role_permission alter column scope drop default;

alter table workspace_role drop constraint ck_workspace_role_code;
alter table workspace_role add constraint ck_workspace_role_code
    check (code in ('TENANT_ADMIN', 'HR', 'DEPARTMENT_HEAD'));

insert into workspace_role (id, tenant_id, code, name)
select gen_random_uuid(), id, 'DEPARTMENT_HEAD', 'Trưởng phòng' from workspace;

insert into workspace_role_permission (tenant_id, role_id, permission, scope)
select tenant_id, id, 'REQUEST_SUMMARY_READ', 'DEPARTMENT_TREE' from workspace_role where code = 'DEPARTMENT_HEAD';
