# TestBench sandbox image: every compile step and every test run happens in a
# throwaway container started from this image (network disabled, read-only root,
# non-root user, CPU/memory/PID limits applied by the server at `docker run` time).
FROM debian:bookworm-slim

RUN apt-get update \
 && apt-get install -y --no-install-recommends \
      gcc g++ libc6-dev \
      openjdk-17-jdk-headless \
      python3 \
      nodejs \
      coreutils \
 && rm -rf /var/lib/apt/lists/* \
 && java -Xshare:dump >/dev/null 2>&1 || true

RUN useradd --uid 10001 --create-home --shell /usr/sbin/nologin runner

COPY lc-run /usr/local/bin/lc-run
RUN sed -i 's/\r$//' /usr/local/bin/lc-run && chmod 0755 /usr/local/bin/lc-run

LABEL org.testbench.sandbox="1"
ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONIOENCODING=utf-8 \
    LANG=C.UTF-8
USER 10001:10001
WORKDIR /box
