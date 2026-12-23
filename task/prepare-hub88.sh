#!/bin/sh
# Prepare a local staging identity without contacting a third party.
set -eu
cd "$(dirname "$0")/.."
umask 077
dir=.panel-data/hub88-stage
mkdir -p "$dir"
if [ ! -e "$dir/private.pem" ]; then
  if [ -e "$dir/public.pem" ]; then
    echo 'Public key already exists. Restore the matching private key first.' >&2
    exit 1
  fi
  openssl genrsa -out "$dir/private.pem" 2048
fi
if [ ! -e "$dir/public.pem" ]; then
  openssl rsa -in "$dir/private.pem" -pubout -out "$dir/public.pem"
fi
echo "Staging public key is in $dir/public.pem. Keep private.pem local."
