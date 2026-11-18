# All pipeline dependencies are installed inside the sandbox image.
FROM oven/bun:1.4.4@sha256:1d22548f177f4ff38e0c15baa3c2c46c6c2060ba2d1bc573bb4720b407548f1d

USER root
RUN apt-get update \
    && apt-get install -y --no-install-recommends git ca-certificates \
    && rm -rf /var/lib/apt/lists/*

RUN bun --version \
    && git --version \
    && sh -c 'echo BuildGrid shell ready'

# Keep the base image's non-root user for repository execution.
USER bun
WORKDIR /home/bun
RUN bun --version && git --version && sh -c 'test -w /tmp'
