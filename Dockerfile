# syntax=docker/dockerfile:1.4
# ResearchSathi Production Container Configuration
# Multistage build for backend API and frontend Next.js workspace

FROM node:22-bookworm-slim AS frontend-builder
WORKDIR /workspace

# Install frontend dependencies
COPY package.json package-lock.json ./
COPY apps/web/package.json ./apps/web/
RUN npm ci && npm --prefix apps/web ci

# Copy source and build static bundle
COPY apps/web ./apps/web
RUN npm --prefix apps/web run build

# -----------------------------------------------------------------------------
# Final Production Runtime Stage
# -----------------------------------------------------------------------------
FROM python:3.12-slim-bookworm AS production-runtime

# Install system dependencies (curl for healthchecks, git, libgomp for torch)
RUN apt-get update && apt-get install -y --no-install-recommends \
    curl \
    ca-certificates \
    libgomp1 \
    nodejs \
    npm \
    && rm -rf /var/lib/apt/lists/*

WORKDIR /app

# Create non-root application user
RUN groupadd -r researchsathi && useradd -r -g researchsathi -m -d /home/researchsathi researchsathi

# Install Python backend dependencies
COPY backend/requirements.txt ./backend/
RUN pip install --no-cache-dir --upgrade pip && \
    pip install --no-cache-dir -r backend/requirements.txt

# Copy backend source
COPY backend /app/backend
COPY scripts /app/scripts

# Copy compiled frontend from builder
COPY --from=frontend-builder /workspace/apps/web/.next /app/apps/web/.next
COPY --from=frontend-builder /workspace/apps/web/public /app/apps/web/public
COPY --from=frontend-builder /workspace/apps/web/package.json /app/apps/web/package.json
COPY --from=frontend-builder /workspace/node_modules /app/node_modules
COPY --from=frontend-builder /workspace/apps/web/node_modules /app/apps/web/node_modules

# Create persistent storage directories with proper ownership
RUN mkdir -p /app/backend/data/projects /app/data && \
    chown -R researchsathi:researchsathi /app

USER researchsathi

# Expose backend (8000) and frontend (3000)
EXPOSE 8000 3000

ENV PORT=8000 \
    PYTHONUNBUFFERED=1 \
    NODE_ENV=production \
    ENVIRONMENT=production \
    ENABLE_API_DOCS=0 \
    RESEARCHSATHI_DB_PATH=/app/data/researchsathi.db

# Health check probe against backend
HEALTHCHECK --interval=30s --timeout=5s --start-period=60s --retries=3 \
  CMD curl -f http://localhost:8000/api/health || exit 1

CMD ["python", "-m", "uvicorn", "backend.app.main:app", "--host", "0.0.0.0", "--port", "8000"]
