#!/bin/sh
# Runs the six services on this computer, without an image. Postgres, RabbitMQ and Jaeger still come from Docker.
# Ctrl+C stops the services. "docker compose up -d" starts the ones in Docker again.
set -eu
cd "$(dirname "$0")"
set -a && . ../.env && set +a
docker compose -f ../docker-compose.yml stop identity freight fleet desk agents gateway
docker compose -f ../docker-compose.yml up -d --wait db rabbitmq jaeger
go build -o bin/waybill ./cmd/waybill

export RABBITMQ_URL="amqp://waybill:$RABBITMQ_PASSWORD@localhost:${RABBITMQ_PORT:-5673}/" OTLP_ENDPOINT="http://localhost:${OTLP_PORT:-4319}"
export TRACES_URL="http://localhost:${JAEGER_PORT:-16688}" QUEUES_URL="http://localhost:${RABBITMQ_PAGE_PORT:-15673}"
trap 'trap - INT TERM EXIT; kill 0' INT TERM EXIT
port=4601
for service in identity freight fleet desk agents; do
    SERVICE=$service PORT=$port DATABASE_URL="postgres://waybill:$POSTGRES_PASSWORD@localhost:${DB_PORT:-5437}/waybill_$service?sslmode=disable" ./bin/waybill &
    port=$((port + 1))
done
SERVICE=gateway PORT=${API_PORT:-4600} ./bin/waybill &
wait
