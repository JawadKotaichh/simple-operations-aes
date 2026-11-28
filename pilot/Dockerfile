FROM node:24.16.0-bookworm-slim AS build
WORKDIR /app
COPY pilot/package.json pilot/package-lock.json ./pilot/
RUN npm --prefix pilot ci
COPY src/aesx-draft.js src/workshop-sync.js ./src/
COPY pilot/*.mjs pilot/index.html pilot/style.css pilot/push-worker.js ./pilot/
RUN npm --prefix pilot run build

FROM node:24.16.0-bookworm-slim
WORKDIR /app
RUN mkdir /data && chown node:node /data
COPY --from=build --chown=node:node /app/src ./src
COPY --from=build --chown=node:node /app/pilot/*.mjs /app/pilot/index.html /app/pilot/style.css ./pilot/
COPY --from=build --chown=node:node /app/pilot/dist ./pilot/dist
COPY --from=build --chown=node:node /app/pilot/push-worker.js ./pilot/
COPY --from=build --chown=node:node /app/pilot/node_modules ./pilot/node_modules
USER node
CMD ["node", "pilot/server.mjs"]
