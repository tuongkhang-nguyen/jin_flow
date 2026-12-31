-- Where a workspace files a type and what it is for. Both come from the current release.
alter table request_type
    add column category varchar(60),
    add column description varchar(200);
