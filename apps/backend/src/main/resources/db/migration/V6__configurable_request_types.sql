-- JF.5b. Whoever leads a department can approve for it, without being everyone's direct manager.
alter table department
    add column head_id uuid,
    add constraint fk_department_head foreign key (tenant_id, head_id) references membership (tenant_id, id);

-- Types a workspace configured itself. LEAVE is built in and has no row.
create table request_type (
    tenant_id uuid not null constraint fk_request_type_workspace references workspace (id),
    code varchar(40) not null constraint ck_request_type_code check (code <> 'LEAVE'),
    name varchar(100) not null constraint ck_request_type_name check (btrim(name) <> ''),
    published boolean not null default false,
    archived boolean not null default false,
    constraint pk_request_type primary key (tenant_id, code)
);
-- The builtin collation also folds accented letters, whatever locale the server uses.
create unique index uq_request_type_tenant_id_name on request_type (tenant_id, lower(name collate "pg_c_utf8"))
    where not archived;

-- The editable draft of a type, and the number of its current release.
create table form_type (
    tenant_id uuid not null,
    code varchar(40) not null,
    draft_name varchar(100) not null,
    draft jsonb not null,
    revision integer not null default 1,
    release integer,
    constraint pk_form_type primary key (tenant_id, code),
    constraint fk_form_type_request_type foreign key (tenant_id, code) references request_type (tenant_id, code)
);

-- Never changed after publishing. Requests keep pointing at the release they were filled in with.
create table form_release (
    tenant_id uuid not null,
    code varchar(40) not null,
    release integer not null,
    definition jsonb not null,
    published_by uuid not null constraint fk_form_release_user_account references user_account (id),
    published_at timestamptz not null default now(),
    constraint pk_form_release primary key (tenant_id, code, release),
    constraint fk_form_release_form_type foreign key (tenant_id, code) references form_type (tenant_id, code)
);

create table form_request (
    tenant_id uuid not null,
    request_id uuid not null,
    round integer not null,
    code varchar(40) not null,
    release integer not null,
    data jsonb not null,
    constraint pk_form_request primary key (tenant_id, request_id, round),
    constraint fk_form_request_approval_request foreign key (tenant_id, request_id)
        references approval_request (tenant_id, id),
    constraint fk_form_request_form_release foreign key (tenant_id, code, release)
        references form_release (tenant_id, code, release)
);

create table form_draft (
    tenant_id uuid not null,
    member_id uuid not null,
    id uuid not null,
    code varchar(40) not null,
    data jsonb not null,
    updated_at timestamptz not null default now(),
    constraint pk_form_draft primary key (tenant_id, member_id, id),
    constraint fk_form_draft_membership foreign key (tenant_id, member_id) references membership (tenant_id, id),
    constraint fk_form_draft_request_type foreign key (tenant_id, code) references request_type (tenant_id, code)
);

-- The steps of a request are fixed when it is sent. Earlier requests went up the line of managers.
alter table approval_request add column steps jsonb;
update approval_request r set steps = (
    select jsonb_agg(jsonb_build_object('kind', 'MANAGER', 'level', n) order by n) from generate_series(1, r.levels) n);
alter table approval_request
    alter column steps set not null,
    add constraint ck_approval_request_steps check (jsonb_array_length(steps) = levels);
