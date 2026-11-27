#!/bin/sh
set -e
case "$1" in
  web)
    # Migrations and the idempotent seed run on every start; both are safe to repeat.
    npm run db:migrate
    npm run db:seed
    exec npm start
    ;;
  worker)
    exec npm run worker
    ;;
  *)
    exec "$@"
    ;;
esac
