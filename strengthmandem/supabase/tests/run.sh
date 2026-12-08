#!/usr/bin/env bash
# Test the cloud-backup migration on a throwaway local Postgres database.
# Usage: PGHOST=... PGPORT=... PGUSER=postgres supabase/tests/run.sh
set -euo pipefail
cd "$(dirname "$0")/.."
DB=strengthmandem_rls_test
psql -q -X -c "drop database if exists $DB" -c "create database $DB"
psql -q -X -d $DB -v ON_ERROR_STOP=1 -f tests/auth_stub.sql
psql -q -X -d $DB -v ON_ERROR_STOP=1 -f migrations/20261207000000_cloud_backup.sql
psql -q -X -t -d $DB -f tests/rls_test.sql
psql -q -X -c "drop database $DB"
