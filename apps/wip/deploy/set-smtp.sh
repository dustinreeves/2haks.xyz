#!/usr/bin/env bash
# Set up playtest code emails through Gmail or Outlook/Hotmail SMTP.
# Run it yourself, in a real terminal (typing the password is hidden):
#   ssh -t 2haks /opt/apps/wip/deploy/set-smtp.sh
# It asks for the sending address and an APP PASSWORD, writes them to .env
# (not in Git), restarts the API and sends one test email.
set -euo pipefail

cd "$(dirname "$0")/.."
ENV_FILE=.env

read -r -p "Gmail/Outlook address that sends the codes: " SMTP_USER
SMTP_USER=$(printf '%s' "$SMTP_USER" | tr -d '[:space:]')
case "$SMTP_USER" in
  *@gmail.com|*@googlemail.com) DEFAULT_HOST=smtp.gmail.com ;;
  *@outlook.com|*@hotmail.com|*@live.com|*@msn.com) DEFAULT_HOST=smtp-mail.outlook.com ;;
  *) DEFAULT_HOST=smtp.gmail.com ;;
esac
read -r -p "SMTP host [$DEFAULT_HOST]: " SMTP_HOST
SMTP_HOST=${SMTP_HOST:-$DEFAULT_HOST}
read -r -s -p "App password (hidden): " SMTP_PASSWORD; echo
read -r -p "Send the test email to [same address]: " TEST_TO
TEST_TO=${TEST_TO:-$SMTP_USER}
[ -n "$SMTP_USER" ] && [ -n "$SMTP_PASSWORD" ] || { echo "Both the address and the app password are needed."; exit 1; }

umask 077
TMP=$(mktemp)
{
  printf 'SMTP_HOST=%s\n' "$SMTP_HOST"
  printf 'SMTP_PORT=587\n'
  printf 'SMTP_USER=%s\n' "$SMTP_USER"
  printf 'SMTP_PASSWORD=%s\n' "$SMTP_PASSWORD"
  printf 'SMTP_FROM=%s\n' "$SMTP_USER"
} > "$TMP"
mv "$TMP" "$ENV_FILE"
chmod 600 "$ENV_FILE"
unset SMTP_PASSWORD

echo "Restarting the API..."
docker compose up -d --force-recreate api > /dev/null 2>&1
sleep 8

echo "Sending a test email to $TEST_TO ..."
docker compose exec -T api python - <<PY
from app import mailer
try:
    mailer.send_code("$TEST_TO", "123456", 15)
    print("SUCCESS: test email sent. Check the inbox (and Spam).")
except Exception as exc:
    print("FAILED:", exc)
PY
