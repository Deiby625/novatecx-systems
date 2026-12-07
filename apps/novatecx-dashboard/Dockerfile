FROM node:24.23.0-bookworm-slim@sha256:8e12e31d005d7c14673383bdc64449a483168ec397230792c493fce5c28013e8 AS build
WORKDIR /app
RUN npm install --global pnpm@11.25.0
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY apps/api-ordenes/package.json apps/api-ordenes/package.json
COPY apps/novatecx-dashboard/package.json apps/novatecx-dashboard/package.json
COPY packages/contracts/package.json packages/contracts/package.json
COPY packages/database/package.json packages/database/package.json
RUN --mount=type=cache,id=novatecx-pnpm-v11,target=/root/.local/share/pnpm/store,sharing=locked \
    pnpm install --frozen-lockfile --no-runtime --network-concurrency=4 --fetch-timeout=120000
COPY . .
RUN pnpm --filter @novatecx/web build

FROM nginxinc/nginx-unprivileged:1.28-alpine@sha256:209331cfcaec00da781f5b8a38e0d1c0abd00cb2b51e6ad385a30abbbdb04e15 AS runtime
ENV PORT=8080 PUBLIC_SCHEME=https API_UPSTREAM=http://api.railway.internal:3000
COPY --from=build /app/apps/novatecx-dashboard/dist /usr/share/nginx/html
COPY infra/proxy.conf /etc/nginx/templates/default.conf.template
USER 101
EXPOSE 8080
