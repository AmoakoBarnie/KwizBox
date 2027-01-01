# syntax=mirror.gcr.io/docker/dockerfile:1@sha256:572cebbc2b15e6f84c077742952674889cb63cd5e9b80abdffcbe587b6f19183

# The pinned images match the verified Docker Hub manifests from CI run 49893689887.
# Google Artifact Registry distributes the same public content-addressed images.

# ---------- frontend (same-origin build) ----------
FROM mirror.gcr.io/library/node:24-alpine@sha256:deb5d6677935319519001805859a80efb24b45a7e9e291f574809f3b938eba6f AS frontend
WORKDIR /app/frontend
COPY frontend/package.json frontend/package-lock.json ./
COPY frontend/patches ./patches
RUN npm ci --no-audit --no-fund
COPY frontend/ ./
ARG VITE_SUPPORT_EMAIL
RUN rm -f .env.production .env.production.local \
    && VITE_API_URL= npm run build

# ---------- Rust backend ----------
FROM mirror.gcr.io/library/rust:1.100.1-bookworm@sha256:e8e9a26557403bec5a37ba8b0c3f57ec0992f984ade7dee820071ab418a86b85 AS build
WORKDIR /src
COPY backend-rust/Cargo.toml backend-rust/Cargo.lock ./
COPY backend-rust/src ./src
COPY backend-rust/migrations ./migrations
RUN cargo build --locked --release --bin kwizbox-backend --bin kwizbox-db-maintenance

# ---------- runtime ----------
FROM mirror.gcr.io/library/debian:bookworm-slim@sha256:e67eeead736ff7bbe258ef088bff683635c561b1fcfefad0806c1df4ab49ce0e AS runtime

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
