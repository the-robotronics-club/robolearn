# The whole site in one image: the pages are built first, then served by the Python server.
# compose.yaml runs it. Everything that has to survive an update is in /data.

FROM node:22-slim AS pages
WORKDIR /app/frontend
COPY frontend/package.json frontend/package-lock.json ./
RUN npm ci --no-fund --no-audit
COPY frontend ./
RUN npm run build

FROM python:3.13-slim
LABEL org.opencontainers.image.title=RoboLearn org.opencontainers.image.source=https://github.com/the-robotronics-club/robolearn
ENV PYTHONUNBUFFERED=1 PYTHONDONTWRITEBYTECODE=1 PIP_DISABLE_PIP_VERSION_CHECK=1 PIP_ROOT_USER_ACTION=ignore
WORKDIR /app
COPY backend/requirements.txt backend/
RUN pip install --no-cache-dir -r backend/requirements.txt
COPY backend backend
RUN pip install --no-cache-dir --no-deps -e backend
COPY content content
COPY --from=pages /app/frontend/dist frontend/dist

# It needs no rights at all, except to write to /data.
RUN useradd --uid 10001 --no-create-home --shell /usr/sbin/nologin robolearn && install -d -o robolearn -g robolearn -m 700 /data
USER robolearn
ENV ROBOLEARN_DATA_DIR=/data ROBOLEARN_CONTENT_DIR=/data/content
EXPOSE 8000
HEALTHCHECK --interval=15s --timeout=5s --start-period=60s \
  CMD ["python", "-c", "import urllib.request; urllib.request.urlopen('http://127.0.0.1:8000/api/auth/me', timeout=4)"]
CMD ["sh", "-c", "robolearn migrate && robolearn update-content && exec robolearn serve --host 0.0.0.0"]
