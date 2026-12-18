FROM python:3.13-slim-bookworm
RUN apt-get update && apt-get install -y --no-install-recommends libpango-1.0-0 libpangoft2-1.0-0 libharfbuzz-subset0 \
 && pip install --no-cache-dir weasyprint==70.0 \
 && rm -rf /var/lib/apt/lists/*
WORKDIR /app
COPY fonts ./fonts
COPY src/b-weasyprint.py ./src/b-weasyprint.py
RUN useradd -m render && mkdir -p /app/out && chown render /app/out
ENV XDG_CACHE_HOME=/tmp
USER render
