#!/usr/bin/env bash
# Deploy backend-20261126-3.zip and frontend-20261126-3.zip on the production host.
# No Docker. Run as root after copying both archives into /root.
set -Eeuo pipefail

BACKEND_DIR=/var/www/backend
FRONTEND_DIR=/var/www/frontend-app
FRONTEND_OLD=/var/www/frontend-app.old
BACKEND_SERVICE=thrifthub
FRONTEND_SERVICE=thriftfront
BACKEND_ZIP=/root/backend-20261126-3.zip
FRONTEND_ZIP=/root/frontend-20261126-3.zip
TARGET_REVISION=d3f7a91c6b42
BACKEND_HEALTH=http://127.0.0.1:8000/api/v1/health
FRONTEND_HEALTH=https://rgthriftinghub.com
DB_BACKUP_DIR=/var/backups/thrifthub
STAMP=$(date +%Y%m%d-%H%M%S)
BACKUP_DIR=/root/deploy-3-backup-${STAMP}
STAGE_DIR=/var/www/.deploy-3-${STAMP}
BACKEND_CHANGED=0
FRONTEND_CHANGED=0

[[ $EUID -eq 0 ]] || { echo "Run as root." >&2; exit 2; }
[[ -f "$BACKEND_ZIP" && -f "$FRONTEND_ZIP" ]] || { echo "Copy both zips into /root first." >&2; exit 2; }
[[ -d "$BACKEND_DIR/app" && -d "$FRONTEND_DIR" ]] || { echo "Live folders not found." >&2; exit 2; }

mkdir -p "$BACKUP_DIR" "$STAGE_DIR/backend" "$STAGE_DIR/frontend" "$DB_BACKUP_DIR"

health() { # url attempts
  local url=$1 attempts=$2 i
  for ((i = 1; i <= attempts; i++)); do
    if curl --connect-timeout 3 --max-time 10 --fail --silent --output /dev/null "$url"; then return 0; fi
    sleep 2
  done
  return 1
}

rollback() {
  local status=$?
  trap - ERR
  set +e
  echo "Deploy failed (exit $status). Rolling back application folders..." >&2
  if (( FRONTEND_CHANGED )); then
    systemctl stop "$FRONTEND_SERVICE"
    rm -rf "$FRONTEND_DIR"
    mv "$FRONTEND_OLD" "$FRONTEND_DIR"
    systemctl restart "$FRONTEND_SERVICE"
  fi
  if (( BACKEND_CHANGED )); then
    rm -rf "$BACKEND_DIR/app"
    cp -a "$BACKUP_DIR/backend-app" "$BACKEND_DIR/app"
    systemctl restart "$BACKEND_SERVICE"
  fi
  echo "Rollback done. Database backup: ${DB_DUMP:-none}. Migrations, if applied, remain applied." >&2
  exit "$status"
}
trap rollback ERR

# 1. Database backup (plain redirect, written by root).
DB_DUMP="$DB_BACKUP_DIR/thrifthub-${STAMP}.dump"
sudo -u postgres pg_dump --format=custom --dbname=thrifthub > "$DB_DUMP"
[[ -s "$DB_DUMP" ]]
echo "Database backup: $DB_DUMP"

# 2. Unpack and check both archives.
unzip -q "$BACKEND_ZIP" -d "$STAGE_DIR/backend"
unzip -q "$FRONTEND_ZIP" -d "$STAGE_DIR/frontend"
test -f "$STAGE_DIR/backend/app/main.py"
test -f "$STAGE_DIR/backend/alembic/versions/${TARGET_REVISION}_expand_product_descriptions.py"
test -f "$STAGE_DIR/frontend/server.js"

# 3. Backend: back up app/, replace only app/, add missing alembic version files.
#    .env, venv and uploads are never touched.
cp -a "$BACKEND_DIR/app" "$BACKUP_DIR/backend-app"
cp -a "$STAGE_DIR/backend/app" "$BACKEND_DIR/app.next"
BACKEND_CHANGED=1
rm -rf "$BACKEND_DIR/app"
mv "$BACKEND_DIR/app.next" "$BACKEND_DIR/app"
mkdir -p "$BACKEND_DIR/alembic/versions"
cp -n "$STAGE_DIR/backend/alembic/versions/"*.py "$BACKEND_DIR/alembic/versions/"

# 4. Migrate only when the database is not already at the target revision.
CURRENT_REVISION=$(cd "$BACKEND_DIR" && ./venv/bin/alembic current 2>/dev/null | awk '{print $1}' | grep -E '^[0-9a-f]{12}$' | head -1 || true)
echo "Alembic current: ${CURRENT_REVISION:-none}"
if [[ "$CURRENT_REVISION" != "$TARGET_REVISION" ]]; then
  (cd "$BACKEND_DIR" && ./venv/bin/alembic upgrade head)
else
  echo "Database already at $TARGET_REVISION; no migration run."
fi

systemctl restart "$BACKEND_SERVICE"
health "$BACKEND_HEALTH" 30 || { echo "Backend health check failed." >&2; false; }
echo "Backend healthy."

# 5. Frontend: keep live public files that the new build does not ship, then swap.
mkdir -p "$STAGE_DIR/frontend/public"
if [[ -d "$FRONTEND_DIR/public" ]]; then
  cp -an "$FRONTEND_DIR/public/." "$STAGE_DIR/frontend/public/"
fi
if [[ -e "$FRONTEND_OLD" ]]; then
  mv "$FRONTEND_OLD" "$BACKUP_DIR/frontend-app.old-previous"
fi
FRONTEND_CHANGED=1
mv "$FRONTEND_DIR" "$FRONTEND_OLD"
mv "$STAGE_DIR/frontend" "$FRONTEND_DIR"
systemctl restart "$FRONTEND_SERVICE"
health "$FRONTEND_HEALTH" 30 || { echo "Frontend health check failed." >&2; false; }

trap - ERR
rm -rf "$STAGE_DIR"
echo "Deploy succeeded."
echo "Backend app backup: $BACKUP_DIR/backend-app"
echo "Previous frontend: $FRONTEND_OLD"
echo "Database backup: $DB_DUMP"
