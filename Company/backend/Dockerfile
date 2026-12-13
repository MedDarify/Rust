# syntax=docker/dockerfile:1

# ---------------------------------------------------------------------------
# Stage 1: cargo-chef base (caches dependency compilation between builds)
# ---------------------------------------------------------------------------
FROM lukemathwalker/cargo-chef:latest-rust-1-bookworm AS chef
WORKDIR /app

# ---------------------------------------------------------------------------
# Stage 2: compute the dependency "recipe"
# ---------------------------------------------------------------------------
FROM chef AS planner
COPY . .
RUN cargo chef prepare --recipe-path recipe.json

# ---------------------------------------------------------------------------
# Stage 3: build dependencies, then the application
# ---------------------------------------------------------------------------
FROM chef AS builder
COPY --from=planner /app/recipe.json recipe.json
# Rebuilt only when dependencies change.
RUN cargo chef cook --release --recipe-path recipe.json

COPY . .
# Use the committed .sqlx metadata (cargo sqlx prepare) instead of a live database.
ENV SQLX_OFFLINE=true
RUN cargo build --release --locked --bin company-backend

# ---------------------------------------------------------------------------
# Stage 4: minimal runtime image
# ---------------------------------------------------------------------------
FROM debian:bookworm-slim AS runtime

RUN apt-get update \
    && apt-get install -y --no-install-recommends ca-certificates curl \
    && rm -rf /var/lib/apt/lists/* \
    && groupadd --system --gid 10001 app \
    && useradd --system --uid 10001 --gid app --no-create-home --shell /usr/sbin/nologin app

WORKDIR /app
COPY --from=builder /app/target/release/company-backend /app/company-backend

USER app
ENV APP_PORT=8080 \
    RUST_LOG=info
EXPOSE 8080

CMD ["/app/company-backend"]