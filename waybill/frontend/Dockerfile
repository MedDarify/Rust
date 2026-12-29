# syntax=docker/dockerfile:1
FROM node:24-alpine AS base
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1

FROM base AS deps
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund

# Lint, types and unit tests. Jenkins builds this stage and runs it.
FROM deps AS check
ENV CI=true
COPY . .
CMD ["npm", "run", "check"]

FROM deps AS build
# Where /api/* is passed on to. Next.js fixes this when it builds.
ARG API_URL=http://gateway:4600
ENV API_URL=${API_URL}
COPY . .
RUN npm run build

FROM base
ENV NODE_ENV=production PORT=3600 HOSTNAME=0.0.0.0
COPY --from=build /app/public ./public
COPY --from=build --chown=node:node /app/.next/standalone ./
COPY --from=build --chown=node:node /app/.next/static ./.next/static
USER node
EXPOSE 3600
CMD ["node", "server.js"]
