FROM debian:bookworm-slim
RUN apt-get update && apt-get install -y --no-install-recommends poppler-utils imagemagick zbar-tools qpdf \
 && rm -rf /var/lib/apt/lists/*
