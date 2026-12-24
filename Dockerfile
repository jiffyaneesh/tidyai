# Multi-stage single-container build for Render / Koyeb Free (512 MB RAM).
# Builds the Vite SPA and serves both /api and dist/ from one origin via tidyai_api.hosted:app.

FROM node:22-slim AS web
WORKDIR /build/apps/web
COPY apps/web/package.json apps/web/package-lock.json ./
RUN npm ci
COPY apps/web/ ./
RUN npm run build

FROM python:3.12-slim AS runtime
ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    TIDYAI_STATIC_DIR=/app/web \
    PORT=8000

WORKDIR /app
COPY services/agent ./services/agent
COPY services/api ./services/api
RUN pip install --no-cache-dir ./services/agent ./services/api \
    && rm -rf /root/.cache/pip

COPY --from=web /build/apps/web/dist /app/web

RUN useradd --create-home --uid 10001 tidyai \
    && chown -R tidyai:tidyai /app
USER tidyai

EXPOSE 8000

HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
  CMD python -c "import os, urllib.request; urllib.request.urlopen(f'http://127.0.0.1:{os.environ.get(\"PORT\", \"8000\")}/health', timeout=4)"

# Single worker fits 512 MB free RAM; --proxy-headers lets rate limits see the real client IP.
CMD ["sh", "-c", "exec uvicorn tidyai_api.hosted:app --host 0.0.0.0 --port ${PORT:-8000} --workers 1 --proxy-headers --forwarded-allow-ips=${FORWARDED_ALLOW_IPS:-*}"]
