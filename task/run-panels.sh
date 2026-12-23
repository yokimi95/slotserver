#!/bin/sh
set -eu
cd "$(dirname "$0")/.."
if ! command -v go >/dev/null 2>&1 && [ -x "$HOME/sdk/go/bin/go" ]; then
    PATH="$HOME/sdk/go/bin:$PATH"
    export PATH
fi
umask 077
mkdir -p .panel-data
go build -o .panel-data/pixelbay .
exec .panel-data/pixelbay panels "$@"
