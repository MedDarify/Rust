FROM node:24-alpine AS deps
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund

FROM deps AS build
COPY . .
RUN npm run build

# Lint, types, contracts and unit tests. Jenkins builds this stage and runs it.
FROM build AS check
ENV CI=true
CMD ["npm", "run", "check"]

FROM node:24-alpine AS prod-deps
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev --no-audit --no-fund && npm cache clean --force

FROM node:24-alpine
WORKDIR /app
ENV NODE_ENV=production
COPY --from=prod-deps /app/node_modules ./node_modules
COPY --from=build /app/dist ./dist
COPY proto ./proto
COPY package.json start.sh ./
# Observe groups errors by this.
ARG RELEASE=local
ENV OBSERVE_SERVICE_VERSION=${RELEASE}
USER node
ENTRYPOINT ["./start.sh"]
CMD ["gateway"]
