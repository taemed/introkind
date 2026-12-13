FROM node:24-slim AS build
WORKDIR /app
ENV CI=true
RUN corepack enable && corepack prepare pnpm@10.34.10 --activate

COPY . .
RUN pnpm install --frozen-lockfile

ARG VITE_CLERK_PUBLISHABLE_KEY=""
ARG BASE_PATH="/"
ENV VITE_CLERK_PUBLISHABLE_KEY=${VITE_CLERK_PUBLISHABLE_KEY} BASE_PATH=${BASE_PATH}
RUN pnpm --filter @workspace/network-agent build && pnpm --filter @workspace/api-server build
RUN pnpm --filter @workspace/api-server deploy --legacy --prod /production

FROM node:24-slim AS runtime
WORKDIR /app
ARG BASE_PATH="/"
ENV NODE_ENV=production SERVE_WEB=true PORT=8080 BASE_PATH=${BASE_PATH}

COPY --from=build /production/node_modules ./artifacts/api-server/node_modules
COPY --from=build /app/artifacts/api-server/package.json ./artifacts/api-server/package.json
COPY --from=build /app/artifacts/api-server/dist ./artifacts/api-server/dist
COPY --from=build /app/artifacts/api-server/companion ./artifacts/api-server/companion
COPY --from=build /app/artifacts/network-agent/dist/public ./artifacts/network-agent/dist/public

USER node
EXPOSE 8080
HEALTHCHECK --interval=30s --timeout=5s --start-period=15s \
  CMD node -e "fetch('http://127.0.0.1:' + (process.env.PORT || 8080) + '/api/healthz').then(r => process.exit(r.ok ? 0 : 1), () => process.exit(1))"
CMD ["node", "--enable-source-maps", "artifacts/api-server/dist/index.mjs"]
