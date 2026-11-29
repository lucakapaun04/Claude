FROM python:3.13-slim
ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1 PIP_NO_CACHE_DIR=1
WORKDIR /app
RUN apt-get update && apt-get install -y --no-install-recommends git && rm -rf /var/lib/apt/lists/*
COPY pyproject.toml ./
COPY factory ./factory
COPY alembic ./alembic
COPY alembic.ini ./
RUN pip install .
# Unprivileged runtime user: agents never get root on the host or in the container.
RUN useradd --create-home --uid 10001 factory \
    && mkdir -p /data/reference /data/games \
    && chown -R factory /data
USER factory
ENV FACTORY_REFERENCE_DIR=/data/reference FACTORY_WORKSPACE_DIR=/data/games
EXPOSE 8000
HEALTHCHECK --interval=30s --timeout=5s --retries=3 \
  CMD python -c "import urllib.request,sys; sys.exit(0 if urllib.request.urlopen('http://127.0.0.1:8000/api/health', timeout=4).status == 200 else 1)"
CMD ["factory", "api", "--host", "0.0.0.0", "--port", "8000"]
