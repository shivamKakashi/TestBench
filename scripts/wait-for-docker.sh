#!/usr/bin/env bash
# Waits (up to ~2 minutes) for the Docker engine to answer. Used by .devcontainer, where the
# docker-in-docker engine may still be starting when the setup command runs.
for _ in $(seq 1 60); do
  if docker info >/dev/null 2>&1; then exit 0; fi
  sleep 2
done
echo "Docker engine did not start. Run 'npm run build-sandbox' by hand once 'docker info' works." >&2
exit 1
