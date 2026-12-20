# Container image for x86-64 and ARM64, see docs/deployment.md.
# Own files (home.json, model.glb) are mounted at /config, never built in.

FROM --platform=$BUILDPLATFORM node:24-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --ignore-scripts
COPY . .
ARG KARTHAGO_BASE=/
RUN KARTHAGO_BASE="$KARTHAGO_BASE" npm run build && mkdir /app/data

# The first stage runs natively and this one only copies files, so building
# for another platform needs no emulation
FROM node:24-alpine AS runtime
WORKDIR /app
COPY --from=build --chown=1000:1000 /app/data /data
COPY server/*.mjs server/login.css /app/server/
COPY --from=build /app/dist /app/dist
ENV NODE_ENV=production
EXPOSE 8080
HEALTHCHECK --interval=60s --timeout=5s --start-period=10s CMD wget -q -O /dev/null http://127.0.0.1:8080/auth/health || exit 1
# Starts as root only where needed (Home Assistant) and then drops to the user "node"
CMD ["node", "server/main.mjs"]
ARG VERSION=dev
LABEL org.opencontainers.image.title="Karthago" \
      org.opencontainers.image.source="https://github.com/inollmann/karthago" \
      org.opencontainers.image.licenses="PolyForm-Noncommercial-1.0.0" \
      org.opencontainers.image.version="$VERSION" \
      io.hass.type="app" \
      io.hass.version="$VERSION"

# Home Assistant has its own names for the platforms
FROM runtime AS runtime-amd64
LABEL io.hass.arch="amd64"
FROM runtime AS runtime-arm64
LABEL io.hass.arch="aarch64"
FROM runtime-$TARGETARCH
