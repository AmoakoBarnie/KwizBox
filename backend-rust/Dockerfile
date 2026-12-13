# syntax=docker/dockerfile:1

# ---------- frontend (same-origin build) ----------
FROM node:24-alpine AS frontend
WORKDIR /app/frontend
COPY frontend/package.json frontend/package-lock.json ./
COPY frontend/patches ./patches
RUN npm ci --no-audit --no-fund
COPY frontend/ ./
RUN rm -f .env.production .env.production.local \
    && VITE_API_URL= npm run build

# ---------- Rust backend ----------
FROM rust:1.100.1-bookworm AS build
WORKDIR /src
COPY backend-rust/Cargo.toml backend-rust/Cargo.lock ./
COPY backend-rust/src ./src
COPY backend-rust/migrations ./migrations
RUN cargo build --locked --release --bin kwizbox-backend --bin kwizbox-db-maintenance

# ---------- runtime ----------
FROM debian:bookworm-slim AS runtime

ENV PYTHONDONTWRITEBYTECODE=1 \
    PORT=8080 \
    DATABASE_URL="sqlite:////data/trivia.db" \
    ENABLE_FOREIGN_KEYS="true" \
    FRONTEND_DIST="/app/frontend/dist" \
    STATIC_QUESTIONS_DIR="/app/static/questions" \
    CURRICULUM_MANIFEST_PATH="/app/backend/curriculum/output/nacca_manifest.json"

WORKDIR /app
COPY --from=build /src/target/release/kwizbox-backend /app/kwizbox-backend
COPY --from=build /src/target/release/kwizbox-db-maintenance /app/kwizbox-db-maintenance
COPY --from=frontend /app/frontend/dist /app/frontend/dist
COPY backend/static /app/static
COPY backend/curriculum/output/nacca_manifest.json /app/backend/curriculum/output/nacca_manifest.json
COPY backend-rust/migrations /app/migrations

RUN mkdir -p /data
EXPOSE 8080
CMD ["/app/kwizbox-backend"]
