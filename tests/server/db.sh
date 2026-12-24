#!/bin/bash
# starts a throwaway Postgres and loads the real schema into it.  usage: db.sh start|reset|stop
B=/usr/lib/postgresql/16/bin; D=/var/lib/postgresql/cutroom; HERE=$(cd "$(dirname "$0")" && pwd); ROOT=$(cd "$HERE/../.." && pwd); PORT=54329
as() { su postgres -s /bin/bash -c "$1"; }
sql() { psql -h 127.0.0.1 -p $PORT -U postgres -v ON_ERROR_STOP=1 -qAt "$@"; }
case $1 in
  stop) as "$B/pg_ctl -D $D stop -m fast" ;;
  start) if ! as "$B/pg_ctl -D $D status" >/dev/null 2>&1; then [ -d $D ] || as "$B/initdb -D $D -A trust -U postgres >/dev/null"; as "$B/pg_ctl -D $D -o '-p $PORT -c listen_addresses=127.0.0.1 -c unix_socket_directories=/tmp -c fsync=off -c max_connections=60' -l $D/log -w start" >/dev/null; fi; $0 reset ;;
  reset) sql -d postgres -c "drop database if exists cutroom with (force)" -c "create database cutroom"; for f in "$HERE/stubs.sql" "$ROOT"/server/0*.sql; do sql -d cutroom -f "$f" || { echo "failed: $f"; exit 1; }; done; echo "database ready" ;;
esac
