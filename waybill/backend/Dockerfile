# syntax=docker/dockerfile:1
FROM golang:1.27.5-alpine AS base
WORKDIR /src
ENV CGO_ENABLED=0 GOFLAGS=-trimpath
COPY go.mod go.sum ./
RUN --mount=type=cache,target=/go/pkg/mod go mod download
COPY . .

# "docker build --target check ." looks at the code. The tests need Postgres and RabbitMQ, so the pipeline runs them in this image.
FROM base AS check
ENV CI=true
RUN --mount=type=cache,target=/go/pkg/mod --mount=type=cache,target=/root/.cache/go-build go install gotest.tools/gotestsum@v1.13.0
RUN test -z "$(gofmt -l .)" || { echo "Not formatted:"; gofmt -l .; exit 1; }
RUN --mount=type=cache,target=/go/pkg/mod --mount=type=cache,target=/root/.cache/go-build go vet ./...
RUN mkdir reports
CMD ["gotestsum", "--junitfile", "reports/unit.xml", "--jsonfile", "reports/tests.json", "--junitfile-testsuite-name", "relative", "--", "-timeout", "5m", "-count=1", "-coverpkg=./internal/...", "-coverprofile=reports/coverage.out", "./..."]

FROM base AS build
RUN --mount=type=cache,target=/go/pkg/mod --mount=type=cache,target=/root/.cache/go-build go build -ldflags="-s -w" -o /waybill ./cmd/waybill

FROM alpine:3.23
RUN adduser -D -u 10001 waybill
COPY --from=build /waybill /usr/local/bin/waybill
USER waybill
EXPOSE 4600
HEALTHCHECK --interval=10s --timeout=4s --retries=6 --start-period=40s --start-interval=2s CMD ["waybill", "check"]
ENTRYPOINT ["waybill"]
