#!/bin/sh
# The official image runs this only when its own named volume is empty.
psql -X -v ON_ERROR_STOP=1 --username "$POSTGRES_USER" --dbname postgres <<'SQL'
\getenv app_password JINFLOW_COMPOSE_APP_PASSWORD
set password_encryption = 'scram-sha-256';
create role jinflow_app login nosuperuser nocreatedb nocreaterole noreplication nobypassrls password :'app_password';
create database jinflow owner jinflow_app;
revoke all privileges on database jinflow from public;
SQL
