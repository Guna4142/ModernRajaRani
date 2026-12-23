# One image: the game server, plus the browser version of the app served from the same address.
FROM node:22-slim AS web
WORKDIR /app
COPY shared shared
COPY mobile/package*.json mobile/
RUN cd mobile && npm ci
COPY mobile mobile
RUN cd mobile && npx expo export --platform web

FROM node:22-slim AS server
WORKDIR /app
COPY shared shared
COPY server/package*.json server/
RUN cd server && npm ci
COPY server server
RUN cd server && npm run build && npm prune --omit=dev

FROM node:22-slim
ENV NODE_ENV=production
WORKDIR /app/server
COPY --from=server /app/server/package.json ./
COPY --from=server /app/server/node_modules node_modules
COPY --from=server /app/server/build build
COPY --from=server /app/server/src/db/migrations src/db/migrations
COPY --from=web /app/mobile/dist /app/mobile/dist
USER node
EXPOSE 4000
CMD ["node", "build/server.js"]
