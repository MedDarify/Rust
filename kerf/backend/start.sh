#!/bin/sh
# One image, six services: "start.sh supply" starts the supply service.
set -eu
export OTEL_SERVICE_NAME="kerf-$1"
exec node --enable-source-maps --import ./dist/common/tracing.js "dist/$1/main.js"
