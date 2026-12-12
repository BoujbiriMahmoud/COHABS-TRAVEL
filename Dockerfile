FROM node:22-bookworm-slim@sha256:bb1bfa8eeb0ecbb463fc52f1b689d147b73f53cc57ab6cf0d22eb27504e27070

ENV EXPO_NO_TELEMETRY=1 CI=1
WORKDIR /workspace
RUN chown node:node /workspace

COPY --chown=node:node package.json package-lock.json ./
USER node
RUN --mount=type=cache,target=/home/node/.npm,uid=1000,gid=1000 npm ci --no-audit --no-fund

COPY --chown=node:node . .
EXPOSE 8081
CMD ["npm", "run", "start:web"]
