# Self-hosted TestOS: builds the static site and serves it with nginx, with the same security and
# cross-origin isolation headers as production (generated from security-headers.ts via dist/_headers).
#
#   docker build -t testos .
#   docker run --rm -p 8080:8080 testos      # http://localhost:8080
#
# Like the public site, the image shows Mac and NeXT only. `--build-arg VITE_PCS=1` adds the PCs (v86 with the
# free FreeDOS and KolibriOS images). It never includes Apple or Microsoft software.

FROM node:22.21.1-bookworm-slim AS build
RUN apt-get update && apt-get install -y --no-install-recommends curl ca-certificates make perl \
  && rm -rf /var/lib/apt/lists/* && corepack enable
WORKDIR /app
COPY package.json pnpm-lock.yaml .npmrc ./
# .npmrc pins use-node-version for local machines; the image already has that Node.
RUN sed -i '/use-node-version/d' .npmrc && pnpm install --frozen-lockfile
COPY . .
ARG VITE_PCS=""
RUN sed -i '/use-node-version/d' .npmrc \
  && if [ "$VITE_PCS" = "1" ]; then make images; fi \
  && pnpm build \
  && node scripts/headers-to-nginx.mjs dist/_headers > /app/nginx.conf

FROM nginxinc/nginx-unprivileged:1.27-alpine
COPY --from=build /app/nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/dist /usr/share/nginx/html
EXPOSE 8080
