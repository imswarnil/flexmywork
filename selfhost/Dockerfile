# Your own copy of the app in one small image. Build it from the top folder of the repository:
#   docker build -f selfhost/Dockerfile -t flexmywork .

# 1. Build the app's pages.
FROM node:24-slim AS web
RUN npm install -g pnpm@12.22.0
WORKDIR /repo
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY apps/app/package.json apps/app/
COPY packages/shared/package.json packages/shared/
RUN pnpm install --frozen-lockfile --filter @flexmywork/app...
COPY apps/app apps/app
COPY packages packages
COPY services/app/src services/app/src
COPY selfhost selfhost
RUN node selfhost/build.mjs

# 2. What the API needs while it runs, and nothing else.
FROM node:24-slim AS api
RUN npm install -g pnpm@12.22.0
WORKDIR /repo
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY services/api/package.json services/api/
COPY services/app/package.json services/app/
RUN pnpm install --frozen-lockfile --filter @flexmywork/app-api --filter @flexmywork/api
COPY services/api/src services/api/src
COPY services/app/src services/app/src
COPY packages/shared packages/shared
COPY selfhost selfhost

# 3. The image that runs: no package manager, no build tools, not as root.
FROM node:24-slim
ENV NODE_ENV=production FMW_HOST=0.0.0.0 FMW_DATA=/data
WORKDIR /repo
COPY --from=api /repo ./
COPY --from=web /repo/selfhost/web selfhost/web
RUN mkdir /data && chown node:node /data
USER node
VOLUME /data
EXPOSE 8210
HEALTHCHECK --interval=30s --timeout=5s --start-period=15s CMD ["node", "-e", "fetch('http://127.0.0.1:' + (process.env.FMW_PORT || 8210) + '/healthz').then((r) => process.exit(r.ok ? 0 : 1), () => process.exit(1))"]
CMD ["node", "selfhost/server.mjs"]
