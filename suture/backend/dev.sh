#!/usr/bin/env bash
# Starts all services on this computer against the database on port 5436. "./dev.sh stop" stops them.
set -euo pipefail
cd "$(dirname "$0")"
mkdir -p target/run
for f in target/run/*.pid; do [ -e "$f" ] && kill "$(cat "$f")" 2>/dev/null || true; rm -f "$f"; done
[ "${1:-}" = stop ] && exit 0
export DEMO_PASSWORD="${DEMO_PASSWORD:-suture-demo}" CLINIC_TIMEZONE="${CLINIC_TIMEZONE:-UTC}"
java="${JAVA_HOME:+$JAVA_HOME/bin/}java"
port=6001
for s in identity care schedule billing insights gateway; do
  GRPC_PORT=$port SERVICE=$s "$java" -Xmx320m -XX:+UseSerialGC -XX:TieredStopAtLevel=1 -jar target/suture.jar > "target/run/$s.log" 2>&1 &
  echo $! > "target/run/$s.pid"
  port=$((port + 1))
done
echo "The logs are in backend/target/run. The API answers on http://localhost:4400/api/docs."
