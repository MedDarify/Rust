FROM golang:1.27.5-alpine AS build
WORKDIR /src
ENV CGO_ENABLED=0 GOFLAGS=-trimpath
COPY go.mod go.sum ./
RUN go mod download
COPY . .
RUN go build -ldflags="-s -w" -o /visits .

FROM alpine:3.23
RUN adduser -D -u 10001 app
COPY --from=build /visits /usr/local/bin/visits
USER app
CMD ["visits"]
