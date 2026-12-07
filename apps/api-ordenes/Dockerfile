FROM node:24.23.0-bookworm-slim@sha256:8e12e31d005d7c14673383bdc64449a483168ec397230792c493fce5c28013e8 AS build
WORKDIR /app
RUN npm install --global pnpm@11.25.0
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY apps/api-ordenes/package.json apps/api-ordenes/package.json
COPY apps/novatecx-dashboard/package.json apps/novatecx-dashboard/package.json
COPY packages/contracts/package.json packages/contracts/package.json
COPY packages/database/package.json packages/database/package.json
# Node is already pinned by the base image. Keep downloads across failed builds.
RUN --mount=type=cache,id=novatecx-pnpm-v11,target=/root/.local/share/pnpm/store,sharing=locked \
    pnpm install --frozen-lockfile --no-runtime --network-concurrency=4 --fetch-timeout=120000
COPY . .
RUN pnpm --filter @novatecx/api build
# pnpm 11 legacy deploy ignores runtime:false while preparing its temporary project.
# Only the build copy drops runtime provisioning; the exact Node version stays pinned above.
RUN node -e "const fs=require('node:fs');const p=JSON.parse(fs.readFileSync('package.json','utf8'));if(process.versions.node!==p.devEngines.runtime.version)throw Error('Node version mismatch');delete p.devEngines;fs.writeFileSync('package.json',JSON.stringify(p));"
RUN --mount=type=cache,id=novatecx-pnpm-v11,target=/root/.local/share/pnpm/store,sharing=locked \
    pnpm --filter @novatecx/api deploy --prod --legacy /release

FROM node:24.23.0-bookworm-slim@sha256:8e12e31d005d7c14673383bdc64449a483168ec397230792c493fce5c28013e8 AS runtime
ENV NODE_ENV=production PORT=3000 HOST=:: MIGRATIONS_DIR=/app/migrations
WORKDIR /app
COPY --from=build --chown=node:node /release/node_modules /app/node_modules
COPY --from=build --chown=node:node /release/dist /app/dist
COPY --from=build --chown=node:node /release/package.json /app/package.json
COPY --from=build --chown=node:node /app/packages/database/migrations /app/migrations
USER node
EXPOSE 3000
CMD ["node", "dist/index.js"]
