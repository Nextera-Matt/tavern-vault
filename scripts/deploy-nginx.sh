#!/usr/bin/env bash
# Installs the Tavern Vault nginx hosts and obtains a certificate if needed.
# Retires dnd.matthodges.uk to a redirect. A failed nginx -t puts the previous files back.
set -euo pipefail

APP=/opt/dnd-app
LIVE=/etc/nginx/conf.d/tavernvault.co.uk.conf
PREVIOUS=/etc/nginx/conf.d/tavernvault.co.uk.conf.previous
HTTP_CONF="$APP/nginx/tavernvault.http.conf"
TLS_CONF="$APP/nginx/tavernvault.co.uk.conf"
CERT=/etc/letsencrypt/live/tavernvault.co.uk/fullchain.pem
ACME=/var/www/tavernvault-acme
OLD_LIVE=/etc/nginx/conf.d/dnd.matthodges.uk.conf
OLD_PREVIOUS=/etc/nginx/conf.d/dnd.matthodges.uk.conf.previous
OLD_REDIRECT="$APP/nginx/dnd.matthodges.uk.redirect.conf"
OLD_CERT=/etc/letsencrypt/live/dnd.matthodges.uk/fullchain.pem

for f in "$HTTP_CONF" "$TLS_CONF" "$OLD_REDIRECT"; do
  if [ ! -f "$f" ]; then
    echo "Missing nginx config: $f" >&2
    exit 1
  fi
done

mkdir -p "$ACME/.well-known/acme-challenge"

restore_previous() {
  if [ -f "$PREVIOUS" ]; then
    cp -p "$PREVIOUS" "$LIVE"
  else
    rm -f "$LIVE"
  fi
}

install_conf() {
  local src=$1
  if [ -f "$LIVE" ]; then cp -p "$LIVE" "$PREVIOUS"; fi
  install -m 644 "$src" "$LIVE"
  if ! nginx -t; then
    echo "nginx rejected $src. Restoring the previous Tavern Vault config." >&2
    restore_previous
    nginx -t
    exit 1
  fi
  systemctl reload nginx
}

retire_old_host() {
  if [ ! -f "$OLD_CERT" ]; then
    echo "Skipping dnd.matthodges.uk retirement because its certificate is missing." >&2
    return 0
  fi
  if [ -f "$OLD_LIVE" ]; then cp -p "$OLD_LIVE" "$OLD_PREVIOUS"; fi
  install -m 644 "$OLD_REDIRECT" "$OLD_LIVE"
  if ! nginx -t; then
    echo "nginx rejected the dnd.matthodges.uk redirect. Restoring the previous old-host config." >&2
    if [ -f "$OLD_PREVIOUS" ]; then
      cp -p "$OLD_PREVIOUS" "$OLD_LIVE"
    else
      rm -f "$OLD_LIVE"
    fi
    nginx -t
    exit 1
  fi
  systemctl reload nginx
  rm -f "$OLD_PREVIOUS"
  echo "dnd.matthodges.uk now redirects to dnd.tavernvault.co.uk."
}

if [ ! -f "$CERT" ]; then
  install_conf "$HTTP_CONF"
  certbot certonly --webroot -w "$ACME" \
    --non-interactive --agree-tos --keep-until-expiring \
    -d tavernvault.co.uk -d www.tavernvault.co.uk -d dnd.tavernvault.co.uk
fi

if [ ! -f "$CERT" ]; then
  echo "Certificate was not issued for tavernvault.co.uk." >&2
  exit 1
fi

install_conf "$TLS_CONF"
rm -f "$PREVIOUS"
retire_old_host
echo "Tavern Vault nginx hosts are live."
