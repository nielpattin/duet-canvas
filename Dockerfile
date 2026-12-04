FROM node:24-alpine AS build
COPY --from=oven/bun:1.4.5-alpine /usr/local/bin/bun /usr/local/bin/bun
WORKDIR /app
COPY package.json bun.lock ./
COPY web/package.json web/
COPY server/package.json server/
RUN bun install --frozen-lockfile
COPY tsconfig.base.json ./
COPY web web
COPY server server
RUN bun run build

# Production-only dependencies, mirroring the old `pnpm deploy --prod` output.
WORKDIR /out
COPY package.json bun.lock ./
COPY web/package.json web/
COPY server/package.json server/
RUN bun install --production --frozen-lockfile

FROM alpine:3.22
# Only the node binary: no npm, yarn or corepack in the runtime image.
RUN apk add --no-cache libstdc++ && mkdir /data && chown 1000:1000 /data
COPY --from=build /usr/local/bin/node /usr/local/bin/node
WORKDIR /app/server
COPY --from=build /out/node_modules node_modules
COPY --from=build /out/server/package.json ./
COPY server/src src
COPY --from=build /app/web/dist ../web/dist
ENV DATA_DIR=/data HOST=0.0.0.0 PORT=5858 NODE_ENV=production CANVAS_DOCKER=1
VOLUME /data
EXPOSE 5858
USER 1000
CMD ["node", "src/index.ts"]
